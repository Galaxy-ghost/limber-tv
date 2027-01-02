package media

import (
	"cmp"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync/atomic"
	"time"
)

type Movie struct {
	Quality, BestQuality       int
	Alternative                *Movie
	Links                      []string
	Size                       int64
	Tag                        string
	Moov, MoovEnd              int64
	Front                      bool
	object, referer, validator string
	rotation                   *rotation
}

var lastResponse atomic.Int64

func RecentResponse() bool { return time.Since(time.Unix(0, lastResponse.Load())) < 2*time.Second }

const Silence = 5 * time.Second

func transport() *http.Transport {
	t := http.DefaultTransport.(*http.Transport).Clone()
	t.DialContext = (&net.Dialer{Timeout: Silence, KeepAlive: 30 * time.Second}).DialContext
	t.TLSHandshakeTimeout = Silence
	t.ResponseHeaderTimeout = Silence
	return t
}

var client = http.Client{
	Transport: transport(),
	CheckRedirect: func(r *http.Request, via []*http.Request) error {
		from, to := via[0].URL, r.URL
		cdn := strings.HasSuffix(from.Host, ".bilivideo.com") && from.Path == to.Path &&
			(strings.HasSuffix(to.Host, ".bilivideo.com") || strings.HasSuffix(to.Host, ".yirujs.com") || strings.HasSuffix(to.Host, ".nexitech.cn"))
		tangdou := strings.HasSuffix(from.Hostname(), ".tangdou.com") && strings.HasSuffix(from.Path, ".mp4") &&
			(strings.HasSuffix(to.Hostname(), ".tangdou.com") || strings.HasSuffix(to.Hostname(), ".qrstuvwxyzab.com") || to.Host == "ctyunsw2dcdn.qnqcdn.net")
		if tangdou {
			r.Header.Del("Referer")
		}
		if len(via) > 3 || to.Scheme != "https" || to.User != nil || (from.Host != to.Host && !cdn && !tangdou) {
			return errors.New("unsafe redirect")
		}
		return nil
	},
}

// Southcn sends HTTP/2 DATA after END_STREAM on concurrent range reads.
var southcn = func() *http.Client {
	t := transport()
	// The clone has already agreed to offer HTTP/2 in its TLS handshake.
	t.TLSClientConfig = nil
	t.Protocols = new(http.Protocols)
	t.Protocols.SetHTTP1(true)
	return &http.Client{Transport: t, CheckRedirect: client.CheckRedirect}
}()

func request(ctx context.Context, link, referer, span, validator string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, link, nil)
	if err != nil {
		return nil, err
	}
	if req.URL.Scheme != "https" || req.URL.User != nil {
		return nil, errors.New("expected HTTPS")
	}
	if !strings.HasSuffix(req.URL.Hostname(), ".tangdou.com") {
		req.Header.Set("User-Agent", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")
	}
	if referer != "" {
		req.Header.Set("Referer", referer)
	}
	if span != "" {
		req.Header.Set("Range", span)
	}
	if validator != "" {
		req.Header.Set("If-Range", validator)
	}
	c := &client
	if req.URL.Hostname() == "gdvideo.southcn.com" {
		c = southcn
	}
	res, err := c.Do(req)
	if err == nil {
		lastResponse.Store(time.Now().UnixNano())
	}
	return res, err
}

var Expired = errors.New("expired media link")

func (m *Movie) Read(ctx context.Context, mirror int, p []byte, off int64) error {
	return m.ReadProgress(ctx, m.Links[mirror], p, off, nil)
}

func (m *Movie) ReadProgress(ctx context.Context, link string, p []byte, off int64, progress func(int)) error {
	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	timer := time.AfterFunc(Silence, func() { cancel(context.DeadlineExceeded) })
	defer timer.Stop()
	end := off + int64(len(p)) - 1
	res, err := request(ctx, link, m.referer, fmt.Sprintf("bytes=%d-%d", off, end), m.validator)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode == 412 || res.StatusCode == 429 {
		return Limited
	}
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
	validator := res.Header.Get("ETag")
	if validator == "" || strings.HasPrefix(validator, "W/") {
		validator = res.Header.Get("Last-Modified")
	}
	if m.validator != "" && validator != m.validator {
		return errors.New("media validator changed")
	}
	for len(p) > 0 {
		n, err := res.Body.Read(p)
		if n > 0 {
			timer.Reset(Silence)
			lastResponse.Store(time.Now().UnixNano())
			if progress != nil {
				progress(n)
			}
			p = p[n:]
		}
		if err != nil && len(p) > 0 {
			if ctx.Err() != nil {
				return context.Cause(ctx)
			}
			if err == io.EOF {
				return io.ErrUnexpectedEOF
			}
			return err
		}
	}
	if m.Size == 0 {
		m.Size = size
		m.validator = validator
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

	ctx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	best, err := Probe(ctx, s, m)
	if err != nil && m.Alternative != nil && !errors.Is(err, Limited) {
		m.Alternative.BestQuality = m.Quality
		return Probe(ctx, s, m.Alternative)
	}
	return best, err
}

func Probe(ctx context.Context, s Source, m *Movie) (*Movie, error) {
	m.BestQuality = max(m.BestQuality, m.Quality)
	if len(m.Links) == 0 {
		return nil, errors.New("no media links")
	}
	ctx, stop := context.WithTimeout(ctx, Silence)
	defer stop()
	head, err := m.connect(ctx)
	if err != nil {
		return nil, err
	}
	if string(head[4:8]) != "ftyp" {
		return nil, errors.New("expected MP4")
	}
	// Signed query parameters change on renewal. The rendition and file identity must not.
	m.Tag = fmt.Sprintf("%x", sha256.Sum256(fmt.Appendf(head, "%v:%d:%s:%s", s, m.Size, m.object, m.validator)))
	if err = m.index(ctx, head); err != nil {
		return nil, err
	}
	return m, nil
}

func (m *Movie) connect(ctx context.Context) ([]byte, error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	type answer struct {
		mirror int
		head   []byte
		err    error
	}
	answers := make(chan answer)
	var found chan []string
	start, next := time.Now(), time.NewTimer(Silence)
	defer next.Stop()
	tried, pending := 0, 0
	nextProbe := func() time.Duration {
		mirrors := len(m.Links)
		if m.CanDiscover() {
			mirrors++
		}
		return time.Until(start.Add(Silence * time.Duration(tried) / time.Duration(mirrors)))
	}
	tryNext := func() {
		if ctx.Err() != nil || found != nil {
			return
		}
		if tried < len(m.Links) {
			i, link := tried, m.Links[tried]
			tried++
			pending++
			go func() {
				head := make([]byte, 4096)
				err := m.ReadProgress(ctx, link, head, 0, nil)
				answers <- answer{i, head, err}
			}()
			next.Reset(nextProbe())
		} else if m.CanDiscover() {
			links := make(chan []string)
			found = links
			go func() { links <- m.Discover(ctx) }()
		}
	}
	tryNext()
	var best *answer
	var err error
	for pending > 0 || found != nil {
		select {
		case <-next.C:
			tryNext()
		case links := <-found:
			found = nil
			m.Links = append(m.Links, links...)
			tryNext()
		case a := <-answers:
			pending--
			if best != nil || errors.Is(err, Limited) {
				continue
			}
			err = a.err
			if err == nil {
				best = &a
			}
			if err == nil || errors.Is(err, Limited) {
				cancel()
			} else {
				tryNext()
			}
		}
	}
	if best == nil {
		return nil, cmp.Or(err, ctx.Err())
	}
	m.Links[0], m.Links[best.mirror] = m.Links[best.mirror], m.Links[0]
	return best.head, nil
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
