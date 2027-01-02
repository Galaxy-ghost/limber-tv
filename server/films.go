package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	"limber-up/server/internal/media"
)

type shelf struct {
	ID    string  `json:"id"`
	Films []video `json:"films"`
}

type film struct {
	video
	Sources                  []media.Source
	key                      string
	reel                     *reel
	movie                    *media.Movie
	source, failed           int
	viewers                  map[string]*viewer
	lookup                   uint64
	renewed, resolving, gone bool
	expires                  time.Time
	next, lastSwitch         time.Time
	readers                  map[*playback]int
	busy                     map[int]bool
	mirrors                  []*mirror
	mirror                   int
	mirrorSearch             chan struct{}
	stopSearch               context.CancelFunc
	// How many chunks may arrive together. See measure.
	width   int
	single  time.Duration
	crowded bool
}

type filmStore struct {
	sync.Mutex
	changed    chan struct{}
	dir        string
	limit      int64
	videos     videoLibrary
	shelves    []shelf
	films      map[string]*film
	order      []*film
	online     atomic.Pointer[[]shelf]
	listed     int
	offline    bool
	active     atomic.Int64
	prefetch   *film
	cancel     context.CancelFunc
	foreground int
}

const workers = 4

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
	for range workers {
		go s.worker(context.Background())
	}
	s.active.Store(time.Now().Unix())
	go s.monitor()
	go s.scan()
	return s
}

// Playing a film finds a dead link at once. This only keeps the list honest.
const recheck = 7 * 24 * time.Hour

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
	if err == nil {
		_, err = test.Write([]byte{1})
		test.Close()
		os.Remove(test.Name())
	}
	// Load existing reels even on a full disk, so the next write can evict one.
	if err != nil && !errors.Is(err, syscall.ENOSPC) {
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
			if r := loadReel(s.dir, f.key, s.limit); r != nil {
				f.reel = r
				if r.Checked > 0 && r.Source >= 0 && r.Source < len(f.Sources) {
					f.next = time.Unix(r.Checked, 0).Add(recheck)
					f.source = r.Source
				}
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
		if !keep[name] && (dataName.MatchString(name) || pendingName.MatchString(name) || mapName.MatchString(name)) {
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
			if f.reel.complete() || (!s.offline && !f.gone) {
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
	s.active.Store(time.Now().Unix())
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
	time.Sleep(250 * time.Millisecond)
	for {
		for _, f := range s.order {
			s.Lock()
			for s.offline || s.foreground > 0 {
				s.wait(context.Background())
			}
			if !f.reel.complete() && !f.resolving && time.Now().After(f.next) && len(f.readers) == 0 {
				ctx, cancel := context.WithCancel(context.Background())
				s.prefetch, s.cancel = f, cancel
				s.resolve(ctx, f, f.source, len(f.Sources), nil)
				for f.resolving {
					s.wait(context.Background())
				}
				cancel()
			}
			s.Unlock()
		}
		time.Sleep(5 * time.Second)
	}
}

func (s *filmStore) advance(f *film, count int) {
	var alternate *media.Movie
	if f.movie != nil {
		alternate = f.movie.Alternative
	}
	s.resolve(context.Background(), f, f.source+1, count, alternate)
}

func (s *filmStore) prioritize(f *film) {
	s.foreground++
	if s.prefetch == f {
		s.prefetch, s.cancel = nil, nil
	} else if s.prefetch != nil {
		s.cancel()
	}
	s.preemptSearchesFor(f)
}

func (s *filmStore) resolve(parent context.Context, f *film, start, count int, alternate *media.Movie) {
	background := s.prefetch == f
	if !background {
		s.prioritize(f)
	}
	f.resolving = true
	source := f.source
	tag := ""
	if f.reel != nil {
		tag = f.reel.Tag
	}
	go func() {
		var m *media.Movie
		var transient bool
		var err error
		i := source
		if alternate != nil {
			ctx, cancel := context.WithTimeout(parent, 10*time.Second)
			m, err = media.Probe(ctx, f.Sources[source], alternate)
			cancel()
			transient = errors.Is(err, media.Limited)
			if m != nil && m.Size > s.limit {
				m = nil
			}
		}
		for n := 0; m == nil && n < count && parent.Err() == nil; n++ {
			i = (start + n) % len(f.Sources)
			ctx, cancel := context.WithTimeout(parent, 18*time.Second)
			candidate, err := media.Open(ctx, f.Sources[i])
			if candidate != nil && candidate.Tag != tag && tag != "" && candidate.Alternative != nil && start == source && i == source {
				// A signed link may have expired after falling back to another encode.
				if other, e := media.Probe(ctx, f.Sources[i], candidate.Alternative); e == nil && other.Tag == tag {
					candidate = other
				}
			}
			cancel()
			if err == nil && candidate.Size <= s.limit {
				m = candidate
				break
			}
			var netErr net.Error
			if errors.Is(err, media.Limited) || errors.As(err, &netErr) || errors.Is(err, context.DeadlineExceeded) {
				transient = true
			}
		}
		s.Lock()
		defer s.Unlock()
		defer s.notify()
		f.resolving = false
		promoted := background && s.prefetch != f
		if s.prefetch == f {
			s.prefetch, s.cancel = nil, nil
		} else {
			s.foreground--
		}
		if f.reel.complete() {
			return
		}
		if parent.Err() != nil {
			if promoted && !s.offline {
				s.resolve(context.Background(), f, start, count, alternate)
			}
			return
		}
		f.lookup++
		f.movie = m
		if m == nil {
			f.failed = 0
			f.renewed = false
			f.next = time.Now().Add(10 * time.Minute)
			if transient || s.offline {
				f.next = time.Now().Add(30 * time.Second)
				return
			}
			f.gone = true
			s.publish()
			return
		}
		f.next = time.Now().Add(recheck)
		f.expires = time.Now().Add(90 * time.Minute)
		if f.gone {
			f.gone = false
			s.publish()
		}
		if i != source {
			log.Printf("影片 %s 换到片源 %d", f.ID, i+1)
		} else if m == alternate {
			log.Printf("影片 %s 换到画质 %d", f.ID, m.Quality)
			// The failed rendition has a second CDN. Count the source
			// only once both renditions have failed.
			f.failed = max(0, f.failed-1)
		}
		f.source = i
		f.busy = map[int]bool{}
		f.mirrors, f.mirrorSearch, f.stopSearch = nil, nil, nil
		f.addMirrors(len(m.Links))
		f.mirror, f.width, f.single, f.crowded = 0, 1, 0, false
		if f.reel != nil && f.reel.Tag != m.Tag {
			f.reel.drop()
			f.reel = nil
		}
		if f.reel == nil && s.room(f, f.warmSize(), false) {
			s.allocate(f)
		} else if f.reel != nil && f.previewReady(f.reel.Have) {
			if err := s.persist(f, -1, nil); err != nil {
				s.diskError(f, err)
			}
		}
	}()
}

func (s *filmStore) allocate(f *film) {
	r, err := createReel(s.dir, f.key, f.movie)
	for s.reclaim(f, err) {
		r, err = createReel(s.dir, f.key, f.movie)
	}
	if err != nil {
		s.diskError(f, err)
		return
	}
	f.reel = r
}

func (s *filmStore) diskError(f *film, err error) {
	log.Printf("无法缓存影片 %s：%v", f.ID, err)
	f.movie = nil
	f.gone = true
	s.publish()
	f.next = time.Now().Add(10 * time.Minute)
	s.notify()
}

type viewer struct {
	tag    string
	retry  int
	lookup uint64
	seen   time.Time
}

func (f *film) viewer(tv string, retry int) *viewer {
	now := time.Now()
	if v := f.viewers[tv]; v != nil && retry >= v.retry && now.Sub(v.seen) < 2*time.Hour {
		v.seen = now
		return v
	}
	if f.viewers == nil {
		f.viewers = make(map[string]*viewer)
	}
	if len(f.viewers) >= 128 && f.viewers[tv] == nil {
		var oldest string
		last := now
		for addr, v := range f.viewers {
			if v.seen.Before(last) {
				oldest, last = addr, v.seen
			}
		}
		delete(f.viewers, oldest)
	}
	v := &viewer{retry: retry, seen: now}
	f.viewers[tv] = v
	return v
}

type playback struct {
	viewer *viewer
	retry  int
	lookup uint64
	store  *filmStore
	film   *film
	reel   *reel
	ctx    context.Context
}

func (s *filmStore) stream(w http.ResponseWriter, r *http.Request) {
	s.active.Store(time.Now().Unix())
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
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	// Behind a proxy or a container network every TV has the same address.
	v := f.viewer(host+" "+r.URL.Query().Get("tv"), retry)
	if s.prefetch == f {
		s.prioritize(f)
	} else if !f.resolving && !f.reel.complete() && !s.offline {
		if f.movie == nil || time.Now().After(f.expires) {
			s.resolve(context.Background(), f, f.source, len(f.Sources), nil)
		} else if retry > v.retry && f.reel != nil && v.tag == f.reel.Tag && v.lookup == f.lookup {
			s.advance(f, len(f.Sources))
		}
	}
	// The saved beginning plays while the server renews the link.
	for f.resolving && ctx.Err() == nil && (retry > v.retry || f.reel == nil || f.reel.Checked == 0) {
		s.wait(ctx)
	}
	if f.movie != nil && f.reel == nil && s.room(f, f.movie.Size, true) {
		s.allocate(f)
	}
	reel := f.reel
	// Chromium can reconnect at byte zero after a short body. Only a new
	// retry number permits it to receive bytes from a different file.
	changed := retry == v.retry && v.tag != "" && reel != nil && v.tag != reel.Tag
	unavailable := !reel.complete() && (s.offline || (f.movie == nil && !f.resolving))
	if ctx.Err() != nil || reel == nil || changed || unavailable || !s.room(f, reel.Size, true) {
		s.Unlock()
		http.Error(w, "film unavailable", http.StatusServiceUnavailable)
		return
	}
	if retry != v.retry {
		v.retry, v.tag = retry, ""
	}
	p := &playback{store: s, film: f, reel: reel, ctx: r.Context(), viewer: v, retry: retry, lookup: f.lookup}
	f.readers[p] = -1
	s.Unlock()
	defer func() {
		s.Lock()
		delete(f.readers, p)
		if (f.resolving || s.yieldsToForeground(f)) && f.stopSearch != nil {
			f.stopSearch()
		}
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
		r.Watched = time.Now().UnixNano()
		if err := s.persist(f, -1, nil); err != nil && !r.complete() {
			s.diskError(f, err)
			return 0, err
		}
	}
	if f.reel != r {
		return 0, io.ErrUnexpectedEOF
	}
	n := 0
	for n < len(buf) {
		i := int(off / chunk)
		if f.readers[p] != i {
			f.readers[p] = i
			if !r.complete() {
				s.active.Store(time.Now().Unix())
			}
			s.notify()
		}
		for r.Have[i] == 0 {
			if s.offline || f.reel != r || (f.movie == nil && !f.resolving) {
				return n, io.ErrUnexpectedEOF
			}
			if err := s.wait(p.ctx); err != nil {
				return n, err
			}
		}
		end := min(len(buf), n+chunk-int(off%chunk))
		count, err := r.file.ReadAt(buf[n:end], off)
		if count > 0 && p.viewer.retry == p.retry {
			p.viewer.tag, p.viewer.lookup = r.Tag, p.lookup
			p.viewer.seen = time.Now()
		}
		n += count
		if err != nil {
			return n, err
		}
		off += int64(count)
	}
	return n, nil
}
