// Package media resolves catalogue entries to one ranged MP4 per rendition.
package media

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

type Source struct {
	Site string `json:"site"`
	ID   string `json:"id,omitempty"`
	Page int    `json:"page,omitempty"`
	URL  string `json:"url,omitempty"`
}

var sites = map[string]func(context.Context, Source) (*Movie, error){
	"bilibili": bilibili,
	"tangdou":  tangdou,
	"url": func(_ context.Context, s Source) (*Movie, error) {
		return &Movie{Links: []string{s.URL}}, nil
	},
}

var Limited = errors.New("site rate limit")

var biliGate struct {
	sync.Mutex
	next  time.Time
	until time.Time
	delay time.Duration
}

func biliAPI(ctx context.Context, query string, out any) error {
	biliGate.Lock()
	defer biliGate.Unlock()
	if time.Now().Before(biliGate.until) {
		return Limited
	}
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(time.Until(biliGate.next)):
	}
	biliGate.next = time.Now().Add(510 * time.Millisecond)
	res, err := request(ctx, "https://api.bilibili.com/x/"+query, "", "", "")
	if err != nil {
		return err
	}
	defer res.Body.Close()
	switch res.StatusCode {
	case 412, 429:
		err = Limited
	case 200:
		reply := struct {
			Code int
			Data any
		}{Data: out}
		err = json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(&reply)
		if reply.Code == -412 || reply.Code == -429 {
			err = Limited
		}
	default:
		return errors.New(res.Status)
	}
	if errors.Is(err, Limited) {
		if time.Since(biliGate.until) > time.Hour {
			biliGate.delay = 0
		}
		biliGate.delay = min(time.Hour, max(30*time.Second, 2*biliGate.delay))
		biliGate.until = time.Now().Add(biliGate.delay)
	}
	return err
}

func bilibili(ctx context.Context, s Source) (*Movie, error) {
	var view struct {
		Pages []struct{ CID int64 }
	}
	id := url.QueryEscape(s.ID)
	if err := biliAPI(ctx, "web-interface/view?bvid="+id, &view); err != nil {
		return nil, err
	}
	page := max(s.Page, 1)
	if page > len(view.Pages) {
		return nil, errors.New("Bilibili page unavailable")
	}
	query := fmt.Sprintf("player/playurl?bvid=%s&cid=%d&", id, view.Pages[page-1].CID)
	standard, err := biliFile(ctx, query+"fnval=1&qn=64")
	if errors.Is(err, Limited) {
		return nil, err
	}
	htmlQuery := query + "platform=html5&high_quality=1&qn=80"
	html, err := biliFile(ctx, htmlQuery)
	if standard == nil && html == nil {
		return nil, err
	}

	// A repeat signals the end of this CDN rotation. Extra requests are
	// useful only for the HTML5 file that will actually play.
	if html != nil && (standard == nil || html.Quality > standard.Quality || html.sameFile(standard)) {
		for len(html.Links) < 3 {
			extra, err := biliFile(ctx, htmlQuery)
			if err != nil || !html.sameFile(extra) {
				break
			}
			n := len(html.Links)
			for _, link := range extra.Links {
				html.add(link)
			}
			if len(html.Links) == n {
				break
			}
		}
	}
	if standard == nil {
		return html, nil
	}
	if html == nil {
		return standard, nil
	}
	if standard.sameFile(html) {
		for _, link := range html.Links {
			standard.add(link)
		}
		standard.Quality = max(standard.Quality, html.Quality)
		return standard, nil
	}
	if html.Quality > standard.Quality {
		standard, html = html, standard
	}
	standard.Alternative = html
	return standard, nil
}

func (m *Movie) sameFile(other *Movie) bool {
	return m.object == other.object && m.Size == other.Size
}

func (m *Movie) add(link string) {
	u, err := url.Parse(link)
	if err != nil || u.Scheme != "https" || !strings.HasSuffix(u.Host, ".bilivideo.com") || u.User != nil {
		return
	}
	if m.object == "" {
		m.object = u.Path
	}
	if m.object != u.Path {
		return
	}
	for _, prev := range m.Links {
		v, _ := url.Parse(prev)
		if v.Host == u.Host {
			return
		}
	}
	m.Links = append(m.Links, link)
}

func biliFile(ctx context.Context, query string) (*Movie, error) {
	var play struct {
		Quality int
		DURL    []struct {
			URL    string
			Backup []string `json:"backup_url"`
			Size   int64
		}
	}
	if err := biliAPI(ctx, query, &play); err != nil {
		return nil, err
	}
	if len(play.DURL) != 1 || play.DURL[0].Size <= 0 {
		return nil, errors.New("no single Bilibili MP4")
	}
	part := play.DURL[0]
	m := &Movie{Quality: play.Quality, Size: part.Size, referer: "https://www.bilibili.com/"}
	for _, link := range append([]string{part.URL}, part.Backup...) {
		m.add(link)
	}
	if len(m.Links) == 0 {
		return nil, errors.New("no Bilibili CDN")
	}
	return m, nil
}

var tangdouID = regexp.MustCompile(`^[0-9]+$`)

func tangdou(ctx context.Context, s Source) (*Movie, error) {
	if !tangdouID.MatchString(s.ID) {
		return nil, errors.New("invalid Tangdou id")
	}
	res, err := request(ctx, "https://api-h5.tangdou.com/mtangdou/video/play?vid="+s.ID, "", "", "")
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode == 412 || res.StatusCode == 429 {
		return nil, Limited
	}
	if res.StatusCode != 200 {
		return nil, errors.New(res.Status)
	}
	var reply struct {
		Code *int
		Data struct {
			VID  json.Number
			Link string `json:"play_url"`
		}
	}
	if err = json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&reply); err != nil {
		return nil, err
	}
	if reply.Code == nil || *reply.Code != 0 || reply.Data.VID.String() != s.ID {
		return nil, errors.New("Tangdou film unavailable")
	}
	u, err := url.Parse(reply.Data.Link)
	if err != nil || u.Scheme != "https" || u.User != nil || !strings.HasSuffix(u.Hostname(), ".tangdou.com") || !strings.HasSuffix(u.Path, ".mp4") {
		return nil, errors.New("unexpected Tangdou media URL")
	}
	return &Movie{Links: []string{reply.Data.Link}, object: u.Path}, nil
}
