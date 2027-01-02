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
	"slices"
	"strings"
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

type siteGate struct {
	turn  chan struct{}
	next  time.Time
	until time.Time
	delay time.Duration
}

var biliGate = siteGate{turn: make(chan struct{}, 1)}

func (g *siteGate) acquire(ctx context.Context) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case g.turn <- struct{}{}:
		return nil
	}
}

func (g *siteGate) release() { <-g.turn }

func biliAPI(ctx context.Context, query string, out any) error {
	if err := biliGate.acquire(ctx); err != nil {
		return err
	}
	defer biliGate.release()
	if time.Now().Before(biliGate.until) {
		return Limited
	}
	select {
	case <-ctx.Done():
	case <-time.After(time.Until(biliGate.next)):
	}
	if ctx.Err() != nil {
		return ctx.Err()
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

	if html != nil && len(html.Links) < 3 {
		html.rotation = &rotation{htmlQuery, &Movie{Links: slices.Clone(html.Links), Size: html.Size, object: html.object}}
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
		standard.rotation = html.rotation
		return standard, nil
	}
	if html.Quality > standard.Quality {
		standard, html = html, standard
	}
	standard.Alternative = html
	return standard, nil
}

// Each HTML5 reply names one or more CDNs of the file, and the next reply may
// name others.
type rotation struct {
	query string
	seen  *Movie
}

func (m *Movie) CanDiscover() bool { return m.rotation != nil }

// Discover asks the site for mirrors that Links lacks. Every request waits its
// turn at the API, so call it only when the known mirrors do not suffice. The
// caller adds the result to Links, and runs one Discover at a time. Canceling
// ctx leaves the rotation as it was, for a later call.
func (m *Movie) Discover(ctx context.Context) []string {
	for m.rotation != nil {
		seen := m.rotation.seen
		n := len(seen.Links)
		extra, err := biliFile(ctx, m.rotation.query)
		if err != nil && errors.Is(ctx.Err(), context.Canceled) {
			return nil
		}
		if err == nil && seen.sameFile(extra) {
			for _, link := range extra.Links {
				seen.add(link)
			}
		}
		// A repeat signals the end of this CDN rotation.
		if len(seen.Links) == n || len(seen.Links) >= 3 {
			m.rotation = nil
		}
		known := &Movie{Links: slices.Clone(m.Links), object: m.object}
		for _, link := range seen.Links[n:] {
			known.add(link)
		}
		if found := known.Links[len(m.Links):]; len(found) > 0 {
			return found
		}
	}
	return nil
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
