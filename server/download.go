package main

import (
	"bytes"
	"context"
	"errors"
	"log"
	"net"
	"slices"
	"sync/atomic"
	"syscall"
	"time"

	"limber-up/server/internal/media"
)

// Reserve a whole film for playback, but only a preview for an unwatched film.
func (s *filmStore) room(target *film, need int64, evict bool) bool {
	for {
		used := need
		for _, f := range s.order {
			if f == target || f.reel == nil {
				continue
			}
			r := f.reel
			if r.Watched != 0 || len(f.readers) > 0 {
				used += r.Size
			} else if f.movie != nil {
				used += f.warmSize()
			} else {
				used += min(r.Size, int64(len(r.Have)-r.remaining)*chunk)
			}
		}
		if used <= s.limit {
			return true
		}
		if !evict || !s.evictOldest(target) {
			return false
		}
	}
}

func (s *filmStore) evictOldest(target *film) bool {
	var oldest *film
	for _, f := range s.order {
		if f == target || f.reel == nil || len(f.readers) > 0 {
			continue
		}
		if oldest == nil || f.reel.Watched < oldest.reel.Watched {
			oldest = f
		}
	}
	if oldest == nil {
		return false
	}
	oldest.reel.drop()
	oldest.reel = nil
	oldest.busy = map[int]bool{}
	if oldest.movie == nil {
		oldest.next = time.Time{}
		s.publish()
	}
	s.notify()
	return true
}

func (s *filmStore) reclaim(f *film, err error) bool {
	return errors.Is(err, syscall.ENOSPC) && s.evictOldest(f)
}

func (f *film) warmSize() int64 {
	m := f.movie
	return min(m.Size, (m.MoovEnd-m.Moov+2*chunk+m.Size*6/int64(f.Seconds)+chunk-1)/chunk*chunk)
}

func (f *film) missing(start, end int) int {
	for i := start; i < min(end, len(f.reel.Have)); i++ {
		if f.reel.Have[i] == 0 && !f.busy[i] {
			return i
		}
	}
	return -1
}

func (f *film) preview() (int, int, int) {
	m := f.movie
	front := m.Size * 6 / int64(f.Seconds)
	if m.Front {
		front += m.MoovEnd
	}
	return int(m.Moov / chunk), int((m.MoovEnd + chunk - 1) / chunk), min(len(f.reel.Have), int((front+chunk-1)/chunk))
}

func (f *film) previewReady(have []byte) bool {
	start, end, front := f.preview()
	return bytes.IndexByte(have[start:end], 0) < 0 && bytes.IndexByte(have[:front], 0) < 0
}

func (f *film) firstMissing() int {
	start, end, front := f.preview()
	if i := f.missing(start, end); i >= 0 {
		return i
	}
	return f.missing(0, front)
}

type mirror struct {
	active  int
	elapsed time.Duration
	retryAt time.Time
}

func (f *film) addMirrors(n int) {
	for range n {
		f.mirrors = append(f.mirrors, new(mirror))
	}
}

func (f *film) canFind() bool { return f.mirrorSearch != nil || f.movie.CanDiscover() }

var errYield = errors.New("another film needs the site")

func (s *filmStore) yieldsToForeground(f *film) bool {
	return s.foreground > 0 && len(f.readers) == 0
}

func (s *filmStore) preemptSearchesFor(f *film) {
	for _, other := range s.order {
		if other.stopSearch != nil && (other == f || len(other.readers) == 0) {
			other.stopSearch()
		}
	}
}

func (s *filmStore) findMirror(f *film) <-chan struct{} {
	if f.mirrorSearch != nil {
		return f.mirrorSearch
	}
	if len(f.readers) > 0 {
		s.preemptSearchesFor(f)
	}
	m, done := f.movie, make(chan struct{})
	ctx, cancel := context.WithTimeout(context.Background(), media.Silence)
	f.mirrorSearch, f.stopSearch = done, cancel
	go func() {
		defer cancel()
		found := m.Discover(ctx)
		s.Lock()
		defer s.Unlock()
		defer close(done)
		if f.movie == m {
			m.Links = append(m.Links, found...)
			f.addMirrors(len(found))
			f.mirrorSearch, f.stopSearch = nil, nil
		}
	}()
	return done
}

func (m *mirror) blocked() bool {
	return time.Now().Before(m.retryAt)
}

func (f *film) pickMirror(tried []int) int {
	// A slow shared connection gains nothing from rotating healthy mirrors.
	if len(tried) == 0 && f.width == 1 && !f.mirrors[f.mirror].blocked() {
		return f.mirror
	}
	best := 0
	score := time.Duration(1<<63 - 1)
	for i := range f.mirrors {
		if slices.Contains(tried, i) {
			continue
		}
		m := f.mirrors[i]
		cost := max(time.Millisecond, m.elapsed) * time.Duration(m.active+1)
		if m.blocked() {
			cost += time.Hour
		} else if m.elapsed == 0 && m.active > 0 {
			cost = time.Second * time.Duration(m.active)
		}
		if cost < score {
			best, score = i, cost
		}
	}
	return best
}

func (f *film) playTime() time.Duration {
	return time.Duration(float64(time.Second) * float64(f.Seconds) * chunk / float64(f.movie.Size))
}

// One chunk at a time leaves the whole line to a waiting TV. Several share a
// line that is fast. A single connection slower than the film gets one trial
// beside a second, because many sites limit each connection. On a slow home
// line the trial gains nothing, and more would only delay the chunk in need.
func (f *film) measure(elapsed time.Duration, together int) {
	play := f.playTime()
	pace := elapsed / time.Duration(together)
	limited := f.single > play && !f.crowded
	switch {
	case pace < play/workers:
		f.width = workers
	case together == 1:
		f.single = pace
		f.width = 1
		if pace > play && !f.crowded {
			f.width = 2
		}
	case limited && pace < f.single*7/10:
		f.width = workers
	default:
		f.width = 1
		f.crowded = f.crowded || limited
	}
}

func (s *filmStore) nextChunk() (*film, int) {
	var chosen *film
	index, priority := -1, 100
	warm := true
	busy, single := false, false
	for _, f := range s.order {
		if s.offline || f.movie == nil || f.reel == nil || f.reel.complete() || f.resolving {
			continue
		}
		busy = busy || len(f.busy) > 0
		full := len(f.busy) >= f.width
		if (f.width == 1 && len(f.readers) > 0) || (f.width < workers && full) {
			single = true
		}
		if full || s.yieldsToForeground(f) {
			continue
		}
		choose := func(i, rank int) {
			if i >= 0 && rank < priority {
				chosen, index, priority = f, i, rank
			}
		}
		for p, pos := range f.readers {
			if pos < 0 || p.reel != f.reel {
				continue
			}
			choose(f.missing(pos, pos+1), 0)
			if priority == 0 {
				return chosen, index
			}
			choose(f.firstMissing(), 1)
			if i := f.missing(pos+1, pos+9); i >= 0 {
				choose(i, 1+i-pos)
			}
		}
		if f.reel.Watched != 0 && priority > 10 {
			choose(f.missing(0, len(f.reel.Have)), 10)
		} else if warm && priority > 20 && f.reel.Watched == 0 {
			i := f.firstMissing()
			if i >= 0 || len(f.busy) > 0 {
				warm = false
			}
			choose(i, 20)
		}
	}
	if single || (chosen != nil && busy && chosen.width == 1) {
		return nil, -1
	}
	return chosen, index
}

type transfer struct {
	mirror   int
	link     *mirror
	data     []byte
	start    time.Time
	received atomic.Int64
	elapsed  time.Duration
	err      error
}

func (t *transfer) remaining() time.Duration {
	n := t.received.Load()
	return time.Since(t.start) / time.Duration(n) * time.Duration(int64(len(t.data))-n)
}

const headStart = 1300 * time.Millisecond

func (s *filmStore) fetch(f *film, off int64, buffers *[3][]byte) ([]byte, error) {
	m := f.movie
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan *transfer, len(buffers))
	var tried []int
	pending := make(map[*transfer]bool)
	var lastByte atomic.Int64
	start := time.Now()
	together := len(f.busy)
	launch := func(i int) {
		slot := 0
		if len(pending) > 0 {
			slot = len(tried)
		}
		if buffers[slot] == nil {
			buffers[slot] = make([]byte, chunk)
		}
		tried = append(tried, i)
		link := m.Links[i]
		t := &transfer{mirror: i, link: f.mirrors[i], data: buffers[slot][:min(chunk, m.Size-off)], start: time.Now()}
		t.link.active++
		pending[t] = true
		go func() {
			t.err = m.ReadProgress(ctx, link, t.data, off, func(n int) {
				t.received.Add(int64(n))
				lastByte.Store(int64(time.Since(start)))
			})
			t.elapsed = time.Since(t.start)
			done <- t
		}()
	}
	launch(f.pickMirror(nil))
	timer := time.NewTimer(headStart)
	defer timer.Stop()
	var data []byte
	var err error
	var found <-chan struct{}
	search := func() {
		if f.resolving || s.yieldsToForeground(f) {
			err = errYield
			cancel()
			return
		}
		found = s.findMirror(f)
	}
	tryNextMirror := func() {
		if len(tried) >= len(f.mirrors) && f.canFind() {
			search()
		} else if len(tried) < len(f.mirrors) || (len(f.mirrors) == 1 && len(tried) == 1 && !errors.Is(err, media.Expired)) {
			launch(f.pickMirror(tried))
			timer.Reset(headStart)
		}
	}
	for len(pending) > 0 || (found != nil && ctx.Err() == nil) {
		s.Unlock()
		var t *transfer
		select {
		case t = <-done:
		case <-found:
			s.Lock()
			found = nil
			if f.movie != m || ctx.Err() != nil {
				cancel()
			} else if len(pending) == 0 {
				tryNextMirror()
			} else {
				timer.Reset(0)
			}
			continue
		case <-timer.C:
			s.Lock()
			if f.movie != m || ctx.Err() != nil {
				cancel()
				continue
			}
			idle := time.Since(start) - time.Duration(lastByte.Load())
			if idle >= media.Silence {
				if !errors.Is(err, media.Expired) {
					err = context.DeadlineExceeded
				}
				cancel()
				continue
			}
			next := -1
			discover := len(tried) >= len(f.mirrors) && f.canFind()
			if len(tried) < len(f.mirrors) {
				next = f.pickMirror(tried)
			}
			if len(tried) >= len(buffers) || (next < 0 && !discover) {
				timer.Reset(media.Silence - idle)
				continue
			}
			if idle < headStart {
				next, discover = f.fasterMirror(pending, tried)
				if next < 0 && !discover {
					timer.Reset(headStart - idle)
					continue
				}
			}
			if discover {
				search()
				timer.Reset(media.Silence - idle)
				continue
			}
			launch(next)
			timer.Reset(headStart)
			continue
		}
		s.Lock()
		delete(pending, t)
		link := t.link
		link.active--
		if t.err != nil && (ctx.Err() == nil || (t.received.Load() == 0 && t.elapsed >= headStart)) {
			link.elapsed = 0
			link.retryAt = time.Now().Add(30 * time.Second)
		} else if t.err != nil && t.elapsed >= headStart {
			link.elapsed = t.elapsed + t.remaining()
		}
		if ctx.Err() != nil || f.movie != m {
			cancel()
			continue
		}
		if t.err == nil {
			link.elapsed, link.retryAt = t.elapsed, time.Time{}
			f.mirror = t.mirror
			f.measure(t.elapsed, max(1, together, len(f.busy)))
			data = t.data
			cancel()
			if t.mirror != tried[0] && time.Since(f.lastSwitch) > 10*time.Second {
				log.Printf("影片 %s 线路 %d 转到 %d", f.ID, tried[0]+1, t.mirror+1)
				f.lastSwitch = time.Now()
			}
			continue
		}
		if errors.Is(t.err, media.Limited) || !errors.Is(err, media.Expired) {
			err = t.err
		}
		if errors.Is(t.err, media.Limited) || time.Since(start)-time.Duration(lastByte.Load()) >= media.Silence {
			cancel()
		} else if len(pending) == 0 {
			tryNextMirror()
		}
	}
	if data != nil {
		return data, nil
	}
	return nil, err
}

// An unknown mirror is worth a try beside one that crawls at less than half
// the speed of the film.
func (f *film) fasterMirror(pending map[*transfer]bool, tried []int) (index int, discover bool) {
	left := time.Duration(1<<63 - 1)
	for t := range pending {
		if t.received.Load() == 0 {
			return -1, false
		}
		left = min(left, t.remaining())
	}
	best, unknown := -1, -1
	for i := range f.mirrors {
		m := f.mirrors[i]
		if slices.Contains(tried, i) || m.blocked() {
			continue
		}
		if m.elapsed == 0 {
			unknown = i
		} else if left >= 2*m.elapsed && (best < 0 || m.elapsed < f.mirrors[best].elapsed) {
			best = i
		}
	}
	if best < 0 && len(pending) == 1 && left > 2*f.playTime() {
		return unknown, unknown < 0 && f.canFind()
	}
	return best, false
}

func (s *filmStore) worker(ctx context.Context) {
	buffers := [3][]byte{make([]byte, chunk)}
	s.Lock()
	defer s.Unlock()
	for ctx.Err() == nil {
		f, i := s.nextChunk()
		if f == nil {
			s.wait(ctx)
			continue
		}
		m, r := f.movie, f.reel
		f.busy[i] = true
		data, err := s.fetch(f, int64(i)*chunk, &buffers)
		if f.movie != m || f.reel != r {
			continue
		}
		if err == nil {
			f.failed = 0
			f.renewed = false
			if err = s.persist(f, i, data); err != nil {
				s.diskError(f, err)
			}
		} else if !f.resolving && !errors.Is(err, errYield) {
			var networkError net.Error
			last := f.failed+1 >= len(f.Sources) && m.Alternative == nil
			if errors.Is(err, media.Limited) || (last && errors.As(err, &networkError)) {
				f.movie = nil
				f.next = time.Now().Add(time.Minute)
			} else if errors.Is(err, media.Expired) && !f.renewed {
				log.Printf("影片 %s 重新获取线路", f.ID)
				f.renewed = true
				s.resolve(context.Background(), f, f.source, len(f.Sources)-f.failed, nil)
			} else {
				f.failed++
				s.advance(f, len(f.Sources)-f.failed)
			}
		}
		if f.reel == r && (f.movie == m || f.movie == nil) {
			delete(f.busy, i)
		}
		s.notify()
	}
}
