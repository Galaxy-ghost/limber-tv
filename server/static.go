package main

import (
	"crypto/sha256"
	"embed"
	"fmt"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"
)

//go:embed all:web
var web embed.FS

var hashed = regexp.MustCompile(`-[A-Z0-9]{8}\.(js|css)$`)

func assets() http.HandlerFunc {
	tags := make(map[string]string)
	err := fs.WalkDir(web, "web", func(name string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		f, err := web.Open(name)
		if err != nil {
			return err
		}
		defer f.Close()
		sum := sha256.New()
		if _, err = io.Copy(sum, f); err != nil {
			return err
		}
		tags[name] = fmt.Sprintf(`"%x"`, sum.Sum(nil))
		return nil
	})
	if err != nil {
		panic(err)
	}
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		name := "web" + r.URL.Path
		if name == "web/" {
			name += "index.html"
		}
		if tags[name] == "" || strings.HasSuffix(name, ".gz") {
			http.NotFound(w, r)
			return
		}
		h := w.Header()
		h.Set("Cache-Control", "no-cache")
		if hashed.MatchString(name) {
			h.Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		typ := mime.TypeByExtension(path.Ext(name))
		if strings.HasSuffix(name, ".webmanifest") {
			typ = "application/manifest+json"
		}
		if typ != "" {
			h.Set("Content-Type", typ)
		}
		if tags[name+".gz"] != "" {
			h.Set("Vary", "Accept-Encoding")
			if acceptsGzip(r.Header.Get("Accept-Encoding")) {
				name += ".gz"
				h.Set("Content-Encoding", "gzip")
			}
		}
		h.Set("ETag", tags[name])
		f, err := web.Open(name)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()
		http.ServeContent(w, r, name, time.Time{}, f.(io.ReadSeeker))
	}
}

func acceptsGzip(header string) bool {
	for part := range strings.SplitSeq(header, ",") {
		encoding, opts, hasOpts := strings.Cut(part, ";")
		if !strings.EqualFold(strings.TrimSpace(encoding), "gzip") {
			continue
		}
		if !hasOpts {
			return true
		}
		q, err := strconv.ParseFloat(strings.TrimPrefix(strings.TrimSpace(opts), "q="), 64)
		return err == nil && q > 0
	}
	return false
}
