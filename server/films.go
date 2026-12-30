package main

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"limber-up/server/internal/media"
)

type shelf struct {
	ID    string  `json:"id"`
	Films []video `json:"films"`
}

type film struct {
	video
	Sources               []media.Source
	key                   string
	reel                  *reel
	movie                 *media.Movie
	source, retry, failed int
	renewed, resolving    bool
	next, lastSwitch      time.Time
	readers               map[*playback]int
	busy                  map[int]bool
	mirrors               []mirror
}

type filmStore struct {
	sync.Mutex
	changed chan struct{}
	dir     string
	limit   int64
	videos  videoLibrary
	shelves []shelf
	films   map[string]*film
	order   []*film
	online  atomic.Pointer[[]shelf]
	listed  int
}

func newFilms(videos videoLibrary) *filmStore {
	s := &filmStore{
		videos: videos, dir: os.Getenv("FILMS_DIR"),
		changed: make(chan struct{}), films: make(map[string]*film),
	}
	if s.dir == "" {
		s.dir = "films"
	}
	gb, err := strconv.ParseFloat(os.Getenv("FILMS_GB"), 64)
	if err != nil {
		gb = 20
	}
	s.limit = int64(gb * (1 << 30))
	if err := s.load(); err != nil {
		log.Printf("在线影片暂不可用：%v", err)
		return s
	}
	s.publish()
	for range 4 {
		go s.worker()
	}
	go s.scan()
	return s
}

var filmID = regexp.MustCompile(`^[a-z0-9_-]+$`)

func (s *filmStore) load() error {
	var catalog struct {
		Shelves []struct {
			ID    string
			Films []*film
		}
	}
	raw, err := web.ReadFile("web/films.json")
	if err != nil {
		return err
	}
	if err = json.Unmarshal(raw, &catalog); err != nil {
		return err
	}
	if err = os.MkdirAll(s.dir, 0700); err != nil {
		return err
	}
	test, err := os.CreateTemp(s.dir, ".write-*")
	if err != nil {
		return err
	}
	_, err = test.Write([]byte{1})
	test.Close()
	os.Remove(test.Name())
	if err != nil {
		return err
	}
	entries, err := os.ReadDir(s.dir)
	if err != nil {
		return err
	}
	keep := map[string]bool{}
	var rest []*film
	var last *film
	for _, group := range catalog.Shelves {
		row := shelf{ID: group.ID}
		for _, f := range group.Films {
			if f == nil || !filmID.MatchString(f.ID) || f.Seconds < 1 || len(f.Sources) == 0 || s.films[f.ID] != nil {
				continue
			}
			f.URL = "/films/" + f.ID
			f.Cover = "/covers/" + f.ID + ".webp"
			f.Voice = s.videos.voice.link(f.Title)
			f.readers = make(map[*playback]int)
			f.key = cacheKey(f.ID, f.Sources)
			// Try the catalogue's other recordings before Bilibili's HTML5 renditions.
			for _, src := range f.Sources {
				if src.Site == "bilibili" {
					src.HTML5 = true
					f.Sources = append(f.Sources, src)
				}
			}
			if r := loadReel(s.dir, f.key, s.limit); r != nil {
				f.reel = r
				keep[r.Name], keep[filepath.Base(r.index)] = true, true
			}
			if f.reel != nil && f.reel.Watched > 0 && (last == nil || f.reel.Watched > last.reel.Watched) {
				last = f
			}
			if len(row.Films) == 0 {
				s.order = append(s.order, f)
			} else {
				rest = append(rest, f)
			}
			s.films[f.ID] = f
			row.Films = append(row.Films, f.video)
		}
		s.shelves = append(s.shelves, row)
	}
	s.order = append(s.order, rest...)
	if last != nil {
		i := slices.Index(s.order, last)
		copy(s.order[1:i+1], s.order[:i])
		s.order[0] = last
	}
	for _, entry := range entries {
		name := entry.Name()
		if !keep[name] && (dataName.MatchString(name) || mapName.MatchString(name)) {
			os.Remove(filepath.Join(s.dir, name))
		}
	}
	s.room(nil, 0, true)
	return nil
}

func (s *filmStore) publish() {
	rows := []shelf{}
	count := 0
	for _, group := range s.shelves {
		row := shelf{ID: group.ID}
		for _, item := range group.Films {
			f := s.films[item.ID]
			if f.reel.complete() || f.movie != nil {
				row.Films = append(row.Films, item)
				count++
			}
		}
		if len(row.Films) > 0 {
			rows = append(rows, row)
		}
	}
	s.online.Store(&rows)
	if count == s.listed {
		return
	}
	s.listed = count
	log.Printf("在线影片 %d/%d 部", count, len(s.films))
}

func (s *filmStore) list(w http.ResponseWriter, _ *http.Request) {
	rows := []shelf{}
	if online := s.online.Load(); online != nil {
		rows = slices.Clip(*online)
	}
	if local := s.videos.scan(); len(local) > 0 {
		rows = append(rows, shelf{"cinema", local})
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(map[string][]shelf{"shelves": rows})
}

func (s *filmStore) notify() {
	close(s.changed)
	s.changed = make(chan struct{})
}

func (s *filmStore) wait(ctx context.Context) error {
	changed := s.changed
	s.Unlock()
	select {
	case <-ctx.Done():
	case <-changed:
	}
	s.Lock()
	return ctx.Err()
}

func (s *filmStore) scan() {
	for {
		for _, f := range s.order {
			s.Lock()
			if f.reel.complete() || f.resolving || time.Now().Before(f.next) || len(f.readers) > 0 {
				s.Unlock()
				continue
			}
			// Recheck the CDN cheaply. Request fresh signed URLs only when needed.
			if m := f.movie; m != nil {
				s.Unlock()
				ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
				err := m.Read(ctx, 0, make([]byte, 4096), 0)
				cancel()
				s.Lock()
				if err == nil {
					f.next = time.Now().Add(15 * time.Minute)
				}
				if err == nil || f.resolving || f.movie != m || f.reel.complete() || len(f.readers) > 0 {
					s.Unlock()
					continue
				}
			}
			s.resolve(f, f.source, len(f.Sources))
			for f.resolving {
				s.wait(context.Background())
			}
			s.Unlock()
		}
		time.Sleep(time.Minute)
	}
}

// A refresh may replace signed URLs without replacing the reel. Readers pin
// the reel itself so a different rendition always ends the old response.
func (s *filmStore) resolve(f *film, start, count int) {
	f.resolving = true
	go func() {
		var m *media.Movie
		var i int
		for n := range count {
			i = (start + n) % len(f.Sources)
			ctx, cancel := context.WithTimeout(context.Background(), 18*time.Second)
			candidate, err := media.Open(ctx, f.Sources[i])
			cancel()
			if err == nil && candidate.Size <= s.limit {
				m = candidate
				break
			}
		}
		s.Lock()
		defer s.Unlock()
		defer s.notify()
		f.resolving = false
		f.next = time.Now().Add(10 * time.Minute)
		if f.reel.complete() {
			return
		}
		if f.movie == nil || m == nil {
			defer s.publish()
		}
		f.movie = m
		if m == nil {
			f.failed = 0
			f.renewed = false
			return
		}
		if i != f.source {
			log.Printf("影片 %s 换到片源 %d", f.ID, i+1)
		}
		f.source = i
		f.busy = map[int]bool{}
		f.mirrors = make([]mirror, len(m.Links))
		if f.reel != nil && f.reel.Tag != m.Tag {
			f.reel.drop()
			f.reel = nil
		}
		if f.reel == nil && s.room(f, f.warmSize(), false) {
			s.allocate(f)
		}
	}()
}

func (s *filmStore) allocate(f *film) {
	r, err := createReel(s.dir, f.key, f.movie)
	if err != nil {
		s.diskError(f, err)
		return
	}
	f.reel = r
}

func (s *filmStore) diskError(f *film, err error) {
	log.Printf("无法缓存影片 %s：%v", f.ID, err)
	f.movie = nil
	s.publish()
	f.next = time.Now().Add(10 * time.Minute)
	s.notify()
}

type playback struct {
	store *filmStore
	film  *film
	reel  *reel
	ctx   context.Context
}

func (s *filmStore) stream(w http.ResponseWriter, r *http.Request) {
	f := s.films[r.PathValue("id")]
	if f == nil {
		http.NotFound(w, r)
		return
	}
	retry, _ := strconv.Atoi(r.URL.Query().Get("retry"))
	ctx, cancel := context.WithTimeout(r.Context(), 35*time.Second)
	defer cancel()
	http.NewResponseController(w).SetWriteDeadline(time.Now().Add(45 * time.Second))
	s.Lock()
	if !f.resolving && !f.reel.complete() && f.movie == nil && time.Now().After(f.next) {
		s.resolve(f, f.source, len(f.Sources))
	}
	for ctx.Err() == nil {
		if f.resolving {
			s.wait(ctx)
			continue
		}
		if retry <= f.retry || f.movie == nil || f.reel.complete() {
			break
		}
		f.retry = retry
		s.resolve(f, f.source+1, len(f.Sources))
	}
	if retry == 0 {
		f.retry = 0
	}
	if !f.reel.complete() && f.movie != nil && f.reel == nil && s.room(f, f.movie.Size, true) {
		s.allocate(f)
	}
	reel := f.reel
	if ctx.Err() != nil || (!reel.complete() && f.movie == nil) || reel == nil || !s.room(f, reel.Size, true) {
		s.Unlock()
		http.Error(w, "film unavailable", http.StatusServiceUnavailable)
		return
	}
	p := &playback{s, f, reel, r.Context()}
	f.readers[p] = -1
	s.Unlock()
	defer func() {
		s.Lock()
		delete(f.readers, p)
		s.notify()
		s.Unlock()
	}()
	w.Header().Set("Content-Type", "video/mp4")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("ETag", `"`+reel.Tag+`"`)
	http.ServeContent(videoWriter{w}, r, f.ID+".mp4", time.Time{}, io.NewSectionReader(p, 0, reel.Size))
}

func (p *playback) ReadAt(buf []byte, off int64) (int, error) {
	s, f, r := p.store, p.film, p.reel
	s.Lock()
	defer s.Unlock()
	if f.reel != r {
		return 0, io.ErrUnexpectedEOF
	}
	if f.readers[p] < 0 {
		if err := r.watch(); err != nil && !r.complete() {
			s.diskError(f, err)
			return 0, err
		}
	}
	n := 0
	for n < len(buf) {
		i := int(off / chunk)
		if f.readers[p] != i {
			f.readers[p] = i
			s.notify()
		}
		for r.Have[i] == 0 {
			if f.reel != r || (f.movie == nil && !f.resolving) {
				return n, io.ErrUnexpectedEOF
			}
			if err := s.wait(p.ctx); err != nil {
				return n, err
			}
		}
		end := min(len(buf), n+chunk-int(off%chunk))
		count, err := r.file.ReadAt(buf[n:end], off)
		n += count
		if err != nil {
			return n, err
		}
		off += int64(count)
	}
	return n, nil
}
