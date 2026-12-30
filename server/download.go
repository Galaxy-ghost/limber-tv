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

func (f *film) pickMirror(tried []int) int {
	// A slow shared connection gains nothing from rotating healthy mirrors.
	stick := len(tried) == 0 && !f.parallel()
	best := 0
	score := time.Duration(1<<63 - 1)
	for i, m := range f.mirrors {
		if slices.Contains(tried, i) {
			continue
		}
		if stick && m.elapsed > 0 && m.retryAt.IsZero() {
			return i
		}
		if !m.retryAt.IsZero() && time.Now().After(m.retryAt) {
			m.elapsed = 0
		}
		cost := max(time.Millisecond, m.elapsed) * time.Duration(m.active+1)
		if m.elapsed == 0 && m.active > 0 {
			cost = time.Second * time.Duration(m.active)
		}
		if cost < score {
			best, score = i, cost
		}
	}
	return best
}

// One chunk at a time leaves the whole line to a waiting TV. Several share a
// line that is fast, or whose single connections can hardly keep up with the
// film, because many sites limit each connection.
func (f *film) parallel() bool {
	play := time.Duration(float64(time.Second) * float64(f.Seconds) * chunk / float64(f.movie.Size))
	return f.pace > 0 && (f.pace < play/workers || f.pace > play*2/3)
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
		parallel := f.parallel()
		busy = busy || len(f.busy) > 0
		if !parallel && (len(f.readers) > 0 || len(f.busy) > 0) {
			single = true
		}
		if !parallel && len(f.busy) > 0 {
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
	if single || (chosen != nil && busy && !chosen.parallel()) {
		return nil, -1
	}
	return chosen, index
}

type transfer struct {
	mirror   int
	data     []byte
	start    time.Time
	received atomic.Int64
	elapsed  time.Duration
	err      error
}

const headStart = 1300 * time.Millisecond

func (s *filmStore) fetch(f *film, off int64, buffers *[3][]byte) ([]byte, error) {
	m, links := f.movie, f.mirrors
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan *transfer, len(buffers))
	var tried []int
	pending := make(map[*transfer]bool)
	var lastByte atomic.Int64
	start := time.Now()
	launch := func(buf []byte) {
		i := f.pickMirror(tried)
		tried = append(tried, i)
		links[i].active++
		t := &transfer{mirror: i, data: buf[:min(chunk, m.Size-off)], start: time.Now()}
		pending[t] = true
		go func() {
			t.err = m.ReadProgress(ctx, i, t.data, off, func(n int) {
				t.received.Add(int64(n))
				lastByte.Store(int64(time.Since(start)))
			})
			t.elapsed = time.Since(t.start)
			done <- t
		}()
	}
	launch(buffers[0])
	timer := time.NewTimer(headStart)
	defer timer.Stop()
	var data []byte
	var err error
	for len(pending) > 0 {
		s.Unlock()
		var t *transfer
		select {
		case t = <-done:
		case <-timer.C:
			s.Lock()
			if f.movie != m || ctx.Err() != nil {
				cancel()
				continue
			}
			idle := time.Since(start) - time.Duration(lastByte.Load())
			if idle >= media.Silence {
				err = context.DeadlineExceeded
				cancel()
				continue
			}
			if len(tried) >= len(links) || len(tried) >= len(buffers) {
				timer.Reset(media.Silence - idle)
				continue
			}
			if idle < headStart && !f.fasterMirror(pending, tried) {
				timer.Reset(headStart - idle)
				continue
			}
			slot := len(tried)
			if buffers[slot] == nil {
				buffers[slot] = make([]byte, chunk)
			}
			launch(buffers[slot])
			timer.Reset(headStart)
			continue
		}
		s.Lock()
		delete(pending, t)
		link := &links[t.mirror]
		link.active--
		if t.err != nil && (ctx.Err() == nil || (t.received.Load() == 0 && t.elapsed >= headStart)) {
			link.elapsed = 10 * time.Second
			link.retryAt = time.Now().Add(30 * time.Second)
		}
		if ctx.Err() != nil || f.movie != m {
			cancel()
			continue
		}
		if t.err == nil {
			link.elapsed, link.retryAt = t.elapsed, time.Time{}
			f.pace = t.elapsed / time.Duration(max(1, len(f.busy)))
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
		} else if len(pending) == 0 && (len(tried) < len(links) || (len(links) == 1 && len(tried) == 1 && !errors.Is(err, media.Expired))) {
			launch(t.data)
			timer.Reset(headStart)
		}
	}
	if data != nil {
		return data, nil
	}
	return nil, err
}

func (f *film) fasterMirror(pending map[*transfer]bool, tried []int) bool {
	next := f.mirrors[f.pickMirror(tried)]
	if next.elapsed == 0 || !next.retryAt.IsZero() {
		return false
	}
	for t := range pending {
		n := t.received.Load()
		if n == 0 {
			return false
		}
		remaining := time.Since(t.start) / time.Duration(n) * time.Duration(int64(len(t.data))-n)
		if remaining < 2*next.elapsed {
			return false
		}
	}
	return true
}

func (s *filmStore) worker() {
	buffers := [3][]byte{make([]byte, chunk)}
	s.Lock()
	for {
		f, i := s.nextChunk()
		if f == nil {
			s.wait(context.Background())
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
		} else if !f.resolving {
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
