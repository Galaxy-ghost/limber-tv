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
	Site  string `json:"site"`
	ID    string `json:"id,omitempty"`
	Page  int    `json:"page,omitempty"`
	URL   string `json:"url,omitempty"`
	HTML5 bool   `json:"-"`
}

var sites = map[string]func(context.Context, Source) (*Movie, error){
	"bilibili": bilibili,
	"sport":    sport,
	"chqa":     chqa,
	"url": func(_ context.Context, s Source) (*Movie, error) {
		return &Movie{Links: []string{s.URL}}, nil
	},
}

func metadata(ctx context.Context, link string, out any) error {
	res, err := request(ctx, link, "", "", "")
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return errors.New(res.Status)
	}
	return json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(out)
}

var biliGate struct {
	sync.Mutex
	next time.Time
}

func biliAPI(ctx context.Context, query string, out any) error {
	biliGate.Lock()
	defer biliGate.Unlock()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-time.After(time.Until(biliGate.next)):
	}
	biliGate.next = time.Now().Add(510 * time.Millisecond)
	return metadata(ctx, "https://api.bilibili.com/x/"+query, out)
}

func bilibili(ctx context.Context, s Source) (*Movie, error) {
	var view struct {
		Data struct{ Pages []struct{ CID int64 } }
	}
	id := url.QueryEscape(s.ID)
	if err := biliAPI(ctx, "web-interface/view?bvid="+id, &view); err != nil {
		return nil, err
	}
	page := max(s.Page, 1)
	if page > len(view.Data.Pages) {
		return nil, errors.New("Bilibili page unavailable")
	}
	query := fmt.Sprintf("player/playurl?bvid=%s&cid=%d&", id, view.Data.Pages[page-1].CID)
	var standard *Movie
	if !s.HTML5 {
		standard, _ = biliFile(ctx, query+"fnval=1&qn=64")
	}
	html, err := biliFile(ctx, query+"platform=html5&high_quality=1&qn=80")
	if standard == nil {
		return html, err
	}
	// The HTML5 link may name another encode. Bilibili uses the same object
	// path on each CDN for a given encode, even when the signatures differ.
	if html != nil && standard.Size == html.Size && standard.object == html.object {
		for _, link := range html.Links {
			standard.add(link)
		}
	}
	return standard, nil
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
		Data struct {
			DURL []struct {
				URL    string
				Backup []string `json:"backup_url"`
				Size   int64
			}
		}
	}
	if err := biliAPI(ctx, query, &play); err != nil {
		return nil, err
	}
	if len(play.Data.DURL) != 1 || play.Data.DURL[0].Size <= 0 {
		return nil, errors.New("no single Bilibili MP4")
	}
	part := play.Data.DURL[0]
	m := &Movie{Size: part.Size, referer: "https://www.bilibili.com/"}
	for _, link := range append([]string{part.URL}, part.Backup...) {
		m.add(link)
	}
	if len(m.Links) == 0 {
		return nil, errors.New("no Bilibili CDN")
	}
	return m, nil
}

var videoSource = regexp.MustCompile(`(?i)<(?:video|source)\b[^>]*\bsrc=["']([^"']+\.mp4)["']`)

func sport(ctx context.Context, s Source) (*Movie, error) {
	return pageMovie(ctx, "https://www.sport.gov.cn/"+s.ID+"/content.html", "www.sport.gov.cn")
}

func chqa(ctx context.Context, s Source) (*Movie, error) {
	return pageMovie(ctx, "https://www.chqa.org.cn/html/"+s.ID+".html", "jianzhantong.oss-cn-beijing.aliyuncs.com")
}

func pageMovie(ctx context.Context, page, host string) (*Movie, error) {
	res, err := request(ctx, page, "", "", "")
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, errors.New(res.Status)
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 512<<10))
	if err != nil {
		return nil, err
	}
	for _, match := range videoSource.FindAllSubmatch(body, -1) {
		u, err := res.Request.URL.Parse(string(match[1]))
		if err == nil && u.Scheme == "https" && u.Host == host {
			return &Movie{Links: []string{u.String()}}, nil
		}
	}
	return nil, errors.New("no MP4 on page")
}
