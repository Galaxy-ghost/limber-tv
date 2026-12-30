package main

import (
	"bytes"
	"context"
	"errors"
	"log"
	"net"
	"slices"
	"time"

	"limber-up/server/internal/media"
)

// Reserve a whole film when playback starts. Startup previews may use free
// space but must never evict a watched film.
func (s *filmStore) room(target *film, need int64, evict bool) bool {
	for {
		used := need
		var oldest *film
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
			if len(f.readers) == 0 && (oldest == nil || r.Watched < oldest.reel.Watched) {
				oldest = f
			}
		}
		if used <= s.limit {
			return true
		}
		if !evict || oldest == nil {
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
	}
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
	// Unused mirrors go first. A fast mirror takes more of the queue as it
	// frees up, and a slow one gets a smaller share even after it finishes.
	best := 0
	score := time.Duration(1<<63 - 1)
	for i, m := range f.mirrors {
		if slices.Contains(tried, i) {
			continue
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

func (s *filmStore) nextChunk() (*film, int) {
	var chosen *film
	index, priority := -1, 100
	warm := true
	for _, f := range s.order {
		if s.offline || f.movie == nil || f.reel == nil || f.reel.complete() || f.resolving {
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
	return chosen, index
}

type transfer struct {
	mirror  int
	data    []byte
	elapsed time.Duration
	err     error
}

// Give a slow request a head start, then race it against another CDN.
// Don't cancel both on a slow connection. Even stalled transfers have a fixed memory bound.
func (s *filmStore) fetch(f *film, off int64, buffers *[3][]byte) ([]byte, error) {
	m := f.movie
	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()
	done := make(chan transfer, len(buffers))
	var tried []int
	links := f.mirrors
	launch := func(buf []byte) {
		i := f.pickMirror(tried)
		tried = append(tried, i)
		links[i].active++
		data := buf[:min(chunk, m.Size-off)]
		go func() {
			start := time.Now()
			err := m.Read(ctx, i, data, off)
			done <- transfer{i, data, time.Since(start), err}
		}()
	}
	launch(buffers[0])
	pending, used := 1, 1
	timer := time.NewTimer(1300 * time.Millisecond)
	defer timer.Stop()
	var data []byte
	var err error
	for pending > 0 {
		s.Unlock()
		var t transfer
		select {
		case t = <-done:
		case <-timer.C:
			s.Lock()
			if data == nil && len(tried) < len(links) && f.movie == m {
				if buffers[used] == nil {
					buffers[used] = make([]byte, chunk)
				}
				launch(buffers[used])
				pending++
				used++
				if used < len(buffers) {
					timer.Reset(1300 * time.Millisecond)
				}
			}
			continue
		}
		s.Lock()
		pending--
		link := &links[t.mirror]
		link.active--
		link.elapsed = t.elapsed
		link.retryAt = time.Time{}
		if t.err != nil {
			link.elapsed = 10 * time.Second
			link.retryAt = time.Now().Add(30 * time.Second)
		}
		if data != nil || f.movie != m {
			continue
		}
		if t.err == nil {
			data = t.data
			cancel()
			if t.mirror != tried[0] && time.Since(f.lastSwitch) > 10*time.Second {
				log.Printf("影片 %s 线路 %d 转到 %d", f.ID, tried[0]+1, t.mirror+1)
				f.lastSwitch = time.Now()
			}
			continue
		}
		if !errors.Is(err, media.Expired) {
			err = t.err
		}
		if (len(tried) < len(links) || (len(links) == 1 && len(tried) == 1 && !errors.Is(err, media.Expired))) && ctx.Err() == nil {
			launch(t.data)
			pending++
		}
	}
	if data != nil {
		return data, nil
	}
	return nil, err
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
				f.retry++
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
