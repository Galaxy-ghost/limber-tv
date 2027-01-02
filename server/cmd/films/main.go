// Command films lends ffprobe and ffmpeg a loopback URL for one source at a time.
package main

import (
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"time"

	"limber-up/server/internal/media"
)

type reader struct {
	ctx   context.Context
	m     *media.Movie
	start int64
	data  []byte
}

func (r *reader) ReadAt(p []byte, off int64) (int, error) {
	if off < r.start || off >= r.start+int64(len(r.data)) {
		r.start = off
		r.data = make([]byte, min(512<<10, r.m.Size-off))
		var err error
		for i := range r.m.Links {
			err = r.m.Read(r.ctx, i, r.data, off)
			if err == nil {
				break
			}
		}
		if err != nil {
			return 0, err
		}
	}
	n := copy(p, r.data[off-r.start:])
	if n < len(p) {
		more, err := r.ReadAt(p[n:], off+int64(n))
		return n + more, err
	}
	return n, nil
}

func main() {
	dec, enc := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
	var server *http.Server
	for {
		var src media.Source
		if dec.Decode(&src) != nil {
			return
		}
		if server != nil {
			server.Close()
		}
		ctx, cancel := context.WithTimeout(context.Background(), 35*time.Second)
		m, err := media.Open(ctx, src)
		for err == nil && m.CanDiscover() {
			m.Links = append(m.Links, m.Discover(ctx)...)
		}
		cancel()
		if err != nil {
			enc.Encode(map[string]string{"error": err.Error()})
			continue
		}
		listener, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			panic(err)
		}
		server = &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			input := &reader{ctx: r.Context(), m: m}
			w.Header().Set("Content-Type", "video/mp4")
			http.ServeContent(w, r, "film.mp4", time.Time{}, io.NewSectionReader(input, 0, m.Size))
		})}
		go server.Serve(listener)
		var hosts []string
		for _, link := range m.Links {
			u, _ := url.Parse(link)
			hosts = append(hosts, u.Host)
		}
		enc.Encode(map[string]any{"url": "http://" + listener.Addr().String() + "/film.mp4", "size": m.Size, "mirrors": hosts, "front": m.Front, "quality": m.Quality, "best": m.BestQuality})
	}
}
