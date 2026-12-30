package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sync"
	"time"

	"limber-up/server/internal/media"
)

const chunk = 1 << 20

type record struct {
	Tag     string
	Size    int64
	Have    []byte
	Watched int64
	Name    string
	Checked int64
	Source  int
}

type reel struct {
	record
	writer    sync.Mutex
	file      *os.File
	index     string
	remaining int
}

func cacheKey(id string, sources []media.Source) string {
	data, _ := json.Marshal(sources)
	return fmt.Sprintf("limber-%x", sha256.Sum256(append(data, id...)))
}

func createReel(dir, key string, m *media.Movie) (*reel, error) {
	file, err := os.CreateTemp(dir, key+"-*.mp4")
	if err != nil {
		return nil, err
	}
	count := int((m.Size + chunk - 1) / chunk)
	r := &reel{
		record:    record{Tag: m.Tag, Size: m.Size, Have: make([]byte, count), Name: filepath.Base(file.Name())},
		remaining: count, file: file, index: filepath.Join(dir, key+".json"),
	}
	err = file.Truncate(m.Size)
	if err != nil {
		file.Close()
		os.Remove(file.Name())
		return nil, err
	}
	return r, nil
}

var dataName = regexp.MustCompile(`^limber-[a-f0-9]{64}-[0-9]+\.mp4$`)
var pendingName = regexp.MustCompile(`^limber-[a-f0-9]{64}-[0-9]+\.mp4\.tmp$`)
var mapName = regexp.MustCompile(`^limber-[a-f0-9]{64}\.json(\.tmp)?$`)

func loadReel(dir, key string, limit int64) *reel {
	name := filepath.Join(dir, key+".json")
	data, err := os.ReadFile(name)
	if err != nil {
		return nil
	}
	r := &reel{index: name}
	if json.Unmarshal(data, &r.record) != nil || !dataName.MatchString(r.Name) || r.Size <= 0 || r.Size > limit || int64(len(r.Have)) != (r.Size+chunk-1)/chunk {
		return nil
	}
	file, err := os.OpenFile(filepath.Join(dir, r.Name), os.O_RDWR, 0)
	if err != nil {
		return nil
	}
	stat, err := file.Stat()
	if err != nil || stat.Size() != r.Size {
		file.Close()
		return nil
	}
	r.file = file
	r.remaining = bytes.Count(r.Have, []byte{0})
	return r
}

func (r *reel) drop() {
	r.file.Close()
	os.Remove(r.index)
	os.Remove(r.file.Name())
}

func (r *reel) complete() bool { return r != nil && r.remaining == 0 }

// Only the same reel's commits need to wait for its disk. The store lock
// protects the snapshot and final rename, never the write or either sync.
func (s *filmStore) persist(f *film, i int, data []byte) error {
	r := f.reel
	s.Unlock()
	r.writer.Lock()
	defer r.writer.Unlock()
	s.Lock()
	for {
		err := s.writeReel(f, r, i, data)
		if !s.reclaim(f, err) {
			return err
		}
	}
}

func (s *filmStore) writeReel(f *film, r *reel, i int, data []byte) error {
	if f.reel != r || (data != nil && r.Have[i] != 0) {
		return nil
	}
	next := r.record
	if data != nil {
		next.Have = bytes.Clone(r.Have)
		next.Have[i] = 1
	}
	if f.movie != nil && f.previewReady(next.Have) {
		next.Checked = time.Now().Unix()
		next.Source = f.source
	}
	tmp := r.file.Name() + ".tmp"
	s.Unlock()
	var err error
	if data != nil {
		if _, err = r.file.WriteAt(data, int64(i)*chunk); err == nil {
			err = r.file.Sync()
		}
	}
	if err == nil {
		err = next.save(tmp)
	}
	s.Lock()
	if f.reel != r || err != nil {
		os.Remove(tmp)
		if f.reel != r {
			return nil
		}
		return err
	}
	if err = os.Rename(tmp, r.index); err != nil {
		os.Remove(tmp)
		return err
	}
	r.Have, r.Checked, r.Source = next.Have, next.Checked, next.Source
	if data != nil {
		r.remaining--
	}
	return nil
}

func (r record) save(tmp string) error {
	file, err := os.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0600)
	if err != nil {
		return err
	}
	if err = json.NewEncoder(file).Encode(r); err == nil {
		err = file.Sync()
	}
	closeErr := file.Close()
	if err != nil {
		return err
	}
	return closeErr
}
