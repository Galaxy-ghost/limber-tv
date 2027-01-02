package main

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/binary"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"limber-up/server/internal/media"
)

var site struct {
	sync.Mutex
	http.Handler
}

func serveSite(t *testing.T, h http.HandlerFunc) {
	site.Lock()
	defer site.Unlock()
	site.Handler = h
	t.Cleanup(func() { serveNothing() })
}

func serveNothing() {
	site.Lock()
	defer site.Unlock()
	site.Handler = http.NotFoundHandler()
}

func check(err error) {
	if err != nil {
		panic(err)
	}
}

func TestMain(m *testing.M) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	check(err)
	cert := &x509.Certificate{
		SerialNumber: big.NewInt(1), NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour),
		IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageCertSign | x509.KeyUsageDigitalSignature,
		DNSNames: []string{"api.bilibili.com", "*.bilivideo.com", "*.tangdou.com", "*.qnqcdn.net", "*.ctyunsw2dcdn.qnqcdn.net", "qnqcdn.net", "*.example.com"},
	}
	der, err := x509.CreateCertificate(rand.Reader, cert, cert, &key.PublicKey, key)
	check(err)
	dir, err := os.MkdirTemp("", "limber-test-*")
	check(err)
	root := filepath.Join(dir, "ca.pem")
	check(os.WriteFile(root, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0600))

	serveNothing()
	origin := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		site.Lock()
		h := site.Handler
		site.Unlock()
		h.ServeHTTP(w, r)
	}))
	origin.TLS = &tls.Config{Certificates: []tls.Certificate{{Certificate: [][]byte{der}, PrivateKey: key}}}
	origin.StartTLS()
	proxy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		out, err := net.Dial("tcp", origin.Listener.Addr().String())
		if err != nil {
			w.WriteHeader(http.StatusBadGateway)
			return
		}
		defer out.Close()
		w.WriteHeader(http.StatusOK)
		in, rest, err := http.NewResponseController(w).Hijack()
		if err != nil {
			return
		}
		defer in.Close()
		go func() {
			io.Copy(out, rest)
			out.Close()
		}()
		io.Copy(in, out)
	}))
	// Both are read once, at the first request.
	os.Setenv("SSL_CERT_FILE", root)
	for _, name := range []string{"HTTPS_PROXY", "https_proxy"} {
		os.Setenv(name, proxy.URL)
	}
	for _, name := range []string{"NO_PROXY", "no_proxy"} {
		os.Unsetenv(name)
	}
	code := m.Run()
	os.RemoveAll(dir)
	os.Exit(code)
}

func mp4(size int, fill byte) []byte {
	data := bytes.Repeat([]byte{fill}, size)
	box := func(at, size int, name string) {
		binary.BigEndian.PutUint32(data[at:], uint32(size))
		copy(data[at+4:], name)
	}
	box(0, 16, "ftyp")
	box(16, 64, "moov")
	box(80, size-80, "mdat")
	return data
}

func serveFile(w http.ResponseWriter, r *http.Request, data []byte) {
	w.Header().Set("ETag", fmt.Sprintf(`"%d-%d"`, len(data), data[len(data)-1]))
	http.ServeContent(w, r, "film.mp4", time.Time{}, bytes.NewReader(data))
}

type biliSite struct {
	sync.Mutex
	html         []string
	htmlQuality  int
	standard     []string
	standardPath string
	files        map[string][]byte
	fault        func(w http.ResponseWriter, r *http.Request, first int64) bool
	silentAPI    int // The API request that gets no answer, counted from one.
	api          int
	hits         map[string]int
}

func (b *biliSite) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Host != "api.bilibili.com" {
		var first int64
		fmt.Sscanf(r.Header.Get("Range"), "bytes=%d-", &first)
		b.Lock()
		b.hits[r.Host]++
		b.Unlock()
		if b.fault != nil && b.fault(w, r, first) {
			return
		}
		serveFile(w, r, b.files[r.URL.Path])
		return
	}
	b.Lock()
	defer b.Unlock()
	b.api++
	if b.api == b.silentAPI {
		b.Unlock()
		<-r.Context().Done()
		b.Lock()
		return
	}
	var data any = map[string]any{"pages": []any{map[string]int{"cid": 7}}}
	if strings.HasSuffix(r.URL.Path, "/playurl") {
		quality, path, hosts := 64, b.standardPath, b.standard
		if r.URL.Query().Get("platform") == "html5" {
			quality, path = b.htmlQuality, "/html.mp4"
			hosts = b.html[:1]
			b.html = append(b.html[1:], b.html[0])
		}
		var links []string
		for _, host := range hosts {
			links = append(links, "https://"+host+".bilivideo.com"+path)
		}
		data = map[string]any{"quality": quality, "durl": []any{map[string]any{
			"url": links[0], "backup_url": links[1:], "size": len(b.files[path]),
		}}}
	}
	json.NewEncoder(w).Encode(map[string]any{"code": 0, "data": data})
}

func (b *biliSite) used(host string) bool {
	b.Lock()
	defer b.Unlock()
	return b.hits[host] != 0
}

func (b *biliSite) requests() int {
	b.Lock()
	defer b.Unlock()
	return b.api
}

func newBili(t *testing.T) *biliSite {
	b := &biliSite{
		html: []string{"a", "b", "c"}, htmlQuality: 80,
		standard: []string{"s"}, standardPath: "/standard.mp4",
		files: map[string][]byte{"/html.mp4": mp4(3<<20, 'h'), "/standard.mp4": mp4(2<<20, 's')},
		hits:  map[string]int{},
	}
	serveSite(t, b.ServeHTTP)
	return b
}

func broken(w http.ResponseWriter) bool {
	http.Error(w, "broken", http.StatusBadGateway)
	return true
}

func newFilm(id string, sources ...media.Source) *film {
	return &film{
		video: video{ID: id, Seconds: 60, URL: "/films/" + id}, Sources: sources,
		key: cacheKey(id, sources), readers: map[*playback]int{},
	}
}

func serveFilms(t *testing.T, films ...*film) (*filmStore, string) {
	s := &filmStore{
		dir: t.TempDir(), limit: 1 << 30, changed: make(chan struct{}),
		films: map[string]*film{}, order: films, shelves: []shelf{{ID: "test"}},
	}
	for _, f := range films {
		s.films[f.ID] = f
		s.shelves[0].Films = append(s.shelves[0].Films, f.video)
	}
	for range workers {
		go s.worker(t.Context())
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /films/{id}", s.stream)
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	return s, server.URL
}

func watch(t *testing.T, server, id string) []byte {
	t.Helper()
	for retry := range 3 {
		res, err := http.Get(fmt.Sprintf("%s/films/%s?tv=1&retry=%d", server, id, retry))
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(res.Body)
		res.Body.Close()
		if err == nil && res.StatusCode == http.StatusOK {
			return body
		}
		t.Logf("retry %d: %s, %v", retry, res.Status, err)
	}
	t.Fatal("the film never played")
	return nil
}

func play(t *testing.T, sources ...media.Source) []byte {
	t.Helper()
	_, server := serveFilms(t, newFilm("film", sources...))
	return watch(t, server, "film")
}

var biliSource = media.Source{Site: "bilibili", ID: "BV1"}

func TestFirstPlayAsksTheSiteOnlyForTheFilm(t *testing.T) {
	b := newBili(t)
	if !bytes.Equal(play(t, biliSource), b.files["/html.mp4"]) {
		t.Error("expected the best quality")
	}
	if n := b.requests(); n != 3 {
		t.Errorf("%d API requests, want the page list and one per encode", n)
	}
}

func TestMirrorTakesOver(t *testing.T) {
	stall := func(r *http.Request) bool {
		<-r.Context().Done()
		return true
	}
	for name, fault := range map[string]func(http.ResponseWriter, *http.Request, int64) bool{
		"down from the start": func(w http.ResponseWriter, r *http.Request, _ int64) bool {
			return r.Host == "a.bilivideo.com" && broken(w)
		},
		"silent from the start": func(_ http.ResponseWriter, r *http.Request, _ int64) bool {
			return r.Host == "a.bilivideo.com" && stall(r)
		},
		"two down from the start": func(w http.ResponseWriter, r *http.Request, _ int64) bool {
			return r.Host != "c.bilivideo.com" && broken(w)
		},
		"fails later": func(w http.ResponseWriter, r *http.Request, first int64) bool {
			return r.Host == "a.bilivideo.com" && first > 0 && broken(w)
		},
		"two fail later": func(w http.ResponseWriter, r *http.Request, first int64) bool {
			return r.Host != "c.bilivideo.com" && first > 0 && broken(w)
		},
		"falls silent later": func(_ http.ResponseWriter, r *http.Request, first int64) bool {
			return r.Host == "a.bilivideo.com" && first > 0 && stall(r)
		},
		"link expires later": func(w http.ResponseWriter, r *http.Request, first int64) bool {
			if r.Host != "a.bilivideo.com" || first == 0 {
				return false
			}
			w.WriteHeader(http.StatusForbidden)
			return true
		},
	} {
		t.Run(name, func(t *testing.T) {
			b := newBili(t)
			b.fault = fault
			if !bytes.Equal(play(t, biliSource), b.files["/html.mp4"]) {
				t.Error("expected the same file from another mirror")
			}
			if b.used("s.bilivideo.com") {
				t.Error("gave up the best quality while it had a mirror")
			}
		})
	}
}

func TestCrawlingMirrorGetsHelp(t *testing.T) {
	b := newBili(t)
	b.fault = func(w http.ResponseWriter, r *http.Request, first int64) bool {
		if r.Host != "a.bilivideo.com" || first == 0 {
			return false
		}
		data := b.files["/html.mp4"]
		end := min(int(first)+chunk, len(data))
		w.Header().Set("ETag", fmt.Sprintf(`"%d-%d"`, len(data), data[len(data)-1]))
		w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", first, end-1, len(data)))
		w.WriteHeader(http.StatusPartialContent)
		for at := int(first); at < end && r.Context().Err() == nil; at += 1024 {
			w.Write(data[at:min(at+1024, end)])
			w.(http.Flusher).Flush()
			time.Sleep(100 * time.Millisecond)
		}
		return true
	}
	start := time.Now()
	if !bytes.Equal(play(t, biliSource), b.files["/html.mp4"]) {
		t.Error("expected the same file from another mirror")
	}
	if spent := time.Since(start); spent > 30*time.Second {
		t.Errorf("took %v", spent)
	}
}

func TestFallsBackPastTheBestFile(t *testing.T) {
	for name, from := range map[string]int64{"from the start": 0, "later": 1} {
		t.Run("other quality "+name, func(t *testing.T) {
			b := newBili(t)
			b.fault = func(w http.ResponseWriter, r *http.Request, first int64) bool {
				return r.URL.Path == "/html.mp4" && first >= from && broken(w)
			}
			if !bytes.Equal(play(t, biliSource), b.files["/standard.mp4"]) {
				t.Error("expected the other quality")
			}
			for _, host := range []string{"a", "b", "c"} {
				if !b.used(host + ".bilivideo.com") {
					t.Errorf("never tried mirror %s", host)
				}
			}
		})
	}
	t.Run("mirror of the other quality", func(t *testing.T) {
		b := newBili(t)
		b.htmlQuality = 32
		b.fault = func(w http.ResponseWriter, r *http.Request, _ int64) bool {
			return r.Host != "b.bilivideo.com" && broken(w)
		}
		if !bytes.Equal(play(t, biliSource), b.files["/html.mp4"]) {
			t.Error("expected the other quality from its second mirror")
		}
	})
	t.Run("other source", func(t *testing.T) {
		b := newBili(t)
		other := mp4(1<<20+9, 'o')
		b.fault = func(w http.ResponseWriter, r *http.Request, _ int64) bool {
			if r.Host == "films.example.com" {
				serveFile(w, r, other)
				return true
			}
			return broken(w)
		}
		if !bytes.Equal(play(t, biliSource, media.Source{Site: "url", URL: "https://films.example.com/o.mp4"}), other) {
			t.Error("expected the other source")
		}
	})
}

func TestExpiredLinkIsRenewedWhenTheSearchStalls(t *testing.T) {
	b := newBili(t)
	b.silentAPI = 4
	b.fault = func(w http.ResponseWriter, r *http.Request, first int64) bool {
		if first == 0 || b.requests() > b.silentAPI {
			return false
		}
		w.WriteHeader(http.StatusForbidden)
		return true
	}
	if !bytes.Equal(play(t, biliSource), b.files["/html.mp4"]) {
		t.Error("expected the same file through a new link")
	}
}

func TestSearchGivesWayToAnotherFilm(t *testing.T) {
	t.Run("on demand", func(t *testing.T) { switchFilms(t, false) })
	t.Run("while prefetching", func(t *testing.T) { switchFilms(t, true) })
}

func switchFilms(t *testing.T, prefetch bool) {
	t.Helper()
	b := newBili(t)
	b.silentAPI = 4
	b.fault = func(w http.ResponseWriter, r *http.Request, first int64) bool {
		return r.Host == "a.bilivideo.com" && first > 0 && broken(w)
	}
	next := newFilm("film", media.Source{Site: "bilibili", ID: "BV2"})
	store, server := serveFilms(t, newFilm("left", biliSource), next)
	res, err := http.Get(server + "/films/left?tv=1")
	if err != nil {
		t.Fatal(err)
	}
	for b.requests() < b.silentAPI && t.Context().Err() == nil {
		time.Sleep(10 * time.Millisecond)
	}
	if prefetch {
		store.Lock()
		ctx, cancel := context.WithCancel(t.Context())
		defer cancel()
		store.prefetch, store.cancel = next, cancel
		store.resolve(ctx, next, 0, len(next.Sources), nil)
		store.Unlock()
	}
	res.Body.Close()
	start := time.Now()
	if !bytes.Equal(watch(t, server, "film"), b.files["/html.mp4"]) {
		t.Error("expected the best quality")
	}
	if spent := time.Since(start); spent > 4*time.Second {
		t.Errorf("waited %v behind the search for a film nobody watches", spent)
	}
	if !bytes.Equal(watch(t, server, "left"), b.files["/html.mp4"]) {
		t.Error("the interrupted search lost the other mirrors")
	}
	if b.used("s.bilivideo.com") {
		t.Error("gave up the best quality while it had a mirror")
	}
}

func TestSelectedPrefetchSurvivesEarlierCancellation(t *testing.T) {
	site := newBili(t)
	next := newFilm("film", biliSource)
	store, _ := serveFilms(t, next)
	store.Lock()
	defer store.Unlock()
	ctx, cancel := context.WithCancel(t.Context())
	store.prefetch, store.cancel = next, cancel
	store.resolve(ctx, next, 0, len(next.Sources), nil)
	cancel()
	store.prioritize(next)
	for next.resolving && t.Context().Err() == nil {
		store.wait(t.Context())
	}
	if next.movie == nil || !site.used("a.bilivideo.com") || store.foreground != 0 {
		t.Error("selecting a canceled prefetch did not finish a fresh foreground lookup")
	}
}

func TestOnlyMirrorHasTimeToAnswer(t *testing.T) {
	b := newBili(t)
	b.html = []string{"a"}
	var once sync.Once
	b.fault = func(http.ResponseWriter, *http.Request, int64) bool {
		once.Do(func() { time.Sleep(3500 * time.Millisecond) })
		return false
	}
	if !bytes.Equal(play(t, biliSource), b.files["/html.mp4"]) {
		t.Error("expected the best quality")
	}
}

func TestNoTimeLeftToProbe(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	m := &media.Movie{Links: []string{"https://films.example.com/o.mp4"}}
	if _, err := media.Probe(ctx, media.Source{}, m); !errors.Is(err, context.Canceled) {
		t.Errorf("got %v", err)
	}
}

func TestSilentMirrorsLeaveTimeForTheOtherQuality(t *testing.T) {
	b := newBili(t)
	b.fault = func(_ http.ResponseWriter, r *http.Request, _ int64) bool {
		if r.URL.Path != "/html.mp4" {
			return false
		}
		<-r.Context().Done()
		return true
	}
	start := time.Now()
	m, err := media.Open(t.Context(), biliSource)
	if err != nil || m.Quality != 64 {
		t.Fatalf("expected the other quality, got %v", err)
	}
	if spent := time.Since(start); spent > 8*time.Second {
		t.Errorf("took %v", spent)
	}
	for _, host := range []string{"a", "b", "c"} {
		if !b.used(host + ".bilivideo.com") {
			t.Errorf("never tried mirror %s", host)
		}
	}
}

func TestStandardFileUsesHTML5Mirrors(t *testing.T) {
	b := newBili(t)
	b.standardPath = "/html.mp4"
	b.fault = func(w http.ResponseWriter, r *http.Request, first int64) bool {
		return r.Host != "c.bilivideo.com" && first > 0 && broken(w)
	}
	if !bytes.Equal(play(t, biliSource), b.files["/html.mp4"]) {
		t.Error("expected the file from the last mirror")
	}
}

func TestTangdouRedirect(t *testing.T) {
	file := mp4(1<<20, 't')
	for target, allowed := range map[string]bool{
		"https://ctyunsw2dcdn.qnqcdn.net/v/1.mp4":      true,
		"http://ctyunsw2dcdn.qnqcdn.net/v/1.mp4":       false,
		"https://u:p@ctyunsw2dcdn.qnqcdn.net/v/1.mp4":  false,
		"https://ctyunsw2dcdn.qnqcdn.net:8443/v/1.mp4": false,
		"https://other.qnqcdn.net/v/1.mp4":             false,
		"https://x.ctyunsw2dcdn.qnqcdn.net/v/1.mp4":    false,
		"https://ctyunsw2dcdn.example.com/v/1.mp4":     false,
	} {
		t.Run(target, func(t *testing.T) {
			serveSite(t, func(w http.ResponseWriter, r *http.Request) {
				switch r.Host {
				case "api-h5.tangdou.com":
					fmt.Fprint(w, `{"code":0,"data":{"vid":"1","play_url":"https://video.tangdou.com/v/1.mp4"}}`)
				case "video.tangdou.com":
					http.Redirect(w, r, target, http.StatusFound)
				default:
					serveFile(w, r, file)
				}
			})
			ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
			defer cancel()
			m, err := media.Open(ctx, media.Source{Site: "tangdou", ID: "1"})
			if allowed && (err != nil || m.Size != int64(len(file))) {
				t.Errorf("refused: %v", err)
			}
			if !allowed && (err == nil || !strings.Contains(err.Error(), "unsafe redirect")) {
				t.Errorf("want a refused redirect, got %v", err)
			}
		})
	}
}
