package media

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"
)

type Movie struct {
	Links              []string
	Size               int64
	Tag                string
	Moov, MoovEnd      int64
	Front              bool
	referer, validator string
}

var client = http.Client{
	Timeout: 12 * time.Second,
	CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) > 3 || r.URL.Scheme != "https" || r.URL.Host != via[0].URL.Host || r.URL.User != nil {
			return errors.New("unsafe redirect")
		}
		return nil
	},
}

func request(ctx context.Context, link, referer, span, validator string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, link, nil)
	if err != nil {
		return nil, err
	}
	if req.URL.Scheme != "https" || req.URL.User != nil {
		return nil, errors.New("expected HTTPS")
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")
	if referer != "" {
		req.Header.Set("Referer", referer)
	}
	if span != "" {
		req.Header.Set("Range", span)
	}
	if validator != "" {
		req.Header.Set("If-Range", validator)
	}
	return client.Do(req)
}

var Expired = errors.New("expired media link")

func (m *Movie) Read(ctx context.Context, mirror int, p []byte, off int64) error {
	end := off + int64(len(p)) - 1
	res, err := request(ctx, m.Links[mirror], m.referer, fmt.Sprintf("bytes=%d-%d", off, end), m.validator)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode == 403 || res.StatusCode == 410 {
		return Expired
	}
	var first, last, size int64
	if res.StatusCode != 206 {
		return errors.New(res.Status)
	}
	if _, err = fmt.Sscanf(res.Header.Get("Content-Range"), "bytes %d-%d/%d", &first, &last, &size); err != nil ||
		first != off || last != end || size <= end || (m.Size != 0 && size != m.Size) {
		return errors.New("wrong media range or size")
	}
	if _, err = io.ReadFull(res.Body, p); err != nil {
		return err
	}
	if m.Size == 0 {
		m.Size = size
		m.validator = res.Header.Get("ETag")
		if m.validator == "" {
			m.validator = res.Header.Get("Last-Modified")
		}
	}
	return nil
}

func Open(ctx context.Context, s Source) (*Movie, error) {
	resolve := sites[s.Site]
	if resolve == nil {
		return nil, fmt.Errorf("unknown site %q", s.Site)
	}
	m, err := resolve(ctx, s)
	if err != nil {
		return nil, err
	}
	if len(m.Links) == 0 {
		return nil, errors.New("no media links")
	}
	head := make([]byte, 4096)
	for i := range m.Links {
		if err = m.Read(ctx, i, head, 0); err == nil {
			m.Links[0], m.Links[i] = m.Links[i], m.Links[0]
			break
		}
	}
	if err != nil {
		return nil, err
	}
	if string(head[4:8]) != "ftyp" {
		return nil, errors.New("expected MP4")
	}
	// Signed query parameters change on renewal. The rendition and file identity must not.
	m.Tag = fmt.Sprintf("%x", sha256.Sum256(fmt.Appendf(head, "%v:%d:%s", s, m.Size, m.validator)))
	if err = m.index(ctx, head); err != nil {
		return nil, err
	}
	return m, nil
}

// Skip top-level boxes by their declared size, including a large mdat before moov.
func (m *Movie) index(ctx context.Context, head []byte) error {
	var pos int64
	m.Front = true
	for range 32 {
		var box []byte
		if pos+16 <= int64(len(head)) {
			box = head[pos:]
		} else {
			box = make([]byte, 16)
			if err := m.Read(ctx, 0, box, pos); err != nil {
				return err
			}
		}
		size := int64(binary.BigEndian.Uint32(box))
		if size == 1 {
			size = int64(binary.BigEndian.Uint64(box[8:]))
		}
		if size < 8 || size > m.Size-pos {
			break
		}
		if string(box[4:8]) == "mdat" {
			m.Front = false
		}
		if string(box[4:8]) == "moov" {
			m.Moov, m.MoovEnd = pos, pos+size
			return nil
		}
		pos += size
	}
	return errors.New("missing MP4 index")
}
