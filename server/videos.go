package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

type videoLibrary struct {
	dir   string
	voice *voice
}

type video struct {
	Title string `json:"title"`
	URL   string `json:"url"`
	Voice string `json:"voice,omitempty"`
	order string
}

func videoType(name string) string {
	if strings.HasPrefix(name, ".") || strings.ContainsAny(name, "/\\:") || !utf8.ValidString(name) {
		return ""
	}
	switch strings.ToLower(path.Ext(name)) {
	case ".mp4", ".m4v":
		return "video/mp4"
	case ".webm":
		return "video/webm"
	}
	return ""
}

var (
	orderNumber = regexp.MustCompile(`^[0-9]+[ .、_－-]+`)
	digits      = regexp.MustCompile(`[0-9]+`)
)

func compareVideos(a, b video) int {
	if a.order == b.order {
		return strings.Compare(a.URL, b.URL)
	}
	return strings.Compare(a.order, b.order)
}

func (library videoLibrary) scan() []video {
	const limit = 100
	items := make([]video, 0, limit+1)
	folder, err := os.Open(library.dir)
	if err != nil {
		return items
	}
	defer folder.Close()
	for {
		batch, err := folder.ReadDir(128)
		for _, entry := range batch {
			name := entry.Name()
			if !entry.Type().IsRegular() || videoType(name) == "" {
				continue
			}
			base := strings.TrimSuffix(name, path.Ext(name))
			title := strings.TrimSpace(orderNumber.ReplaceAllString(base, ""))
			if title == "" {
				title = base
			}
			// Prefix each number with its digit count so even long numbers sort without overflow.
			order := digits.ReplaceAllStringFunc(strings.ToLower(name), func(n string) string {
				n = strings.TrimLeft(n, "0")
				return fmt.Sprintf("%03d%s", len(n), n)
			})
			item := video{title, "/videos/" + url.PathEscape(name), library.voice.link(title), order}
			at, _ := slices.BinarySearchFunc(items, item, compareVideos)
			if at < limit {
				items = slices.Insert(items, at, item)
				items = items[:min(limit, len(items))]
			}
		}
		if err != nil {
			return items
		}
	}
}

func (library videoLibrary) list(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(map[string][]video{"videos": library.scan()})
}

// Long playback can keep making progress without giving a stalled reader an unlimited connection.
type videoWriter struct{ http.ResponseWriter }

func (w videoWriter) Write(p []byte) (int, error) {
	http.NewResponseController(w.ResponseWriter).SetWriteDeadline(time.Now().Add(45 * time.Second))
	return w.ResponseWriter.Write(p)
}

func (library videoLibrary) stream(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	typ := videoType(name)
	if typ == "" {
		http.NotFound(w, r)
		return
	}
	root, err := os.OpenRoot(library.dir)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer root.Close()
	info, err := root.Lstat(name)
	if err != nil || !info.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	file, err := root.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer file.Close()
	current, err := file.Stat()
	if err != nil || !os.SameFile(info, current) {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", typ)
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("ETag", fmt.Sprintf(`"%x-%x"`, current.ModTime().UnixNano(), current.Size()))
	http.ServeContent(videoWriter{w}, r, name, current.ModTime(), file)
}
