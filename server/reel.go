package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"time"

	"limber-up/server/internal/media"
)

const chunk = 1 << 20

type reel struct {
	Tag       string
	Size      int64
	Have      []byte
	Watched   int64
	Name      string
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
		Tag: m.Tag, Size: m.Size, Have: make([]byte, count), remaining: count,
		Name: filepath.Base(file.Name()), file: file, index: filepath.Join(dir, key+".json"),
	}
	if err = file.Truncate(m.Size); err == nil {
		err = file.Sync()
	}
	if err != nil {
		file.Close()
		os.Remove(file.Name())
		return nil, err
	}
	return r, nil
}

var dataName = regexp.MustCompile(`^limber-[a-f0-9]{64}-[0-9]+\.mp4$`)
var mapName = regexp.MustCompile(`^limber-[a-f0-9]{64}\.json(\.tmp)?$`)

func loadReel(dir, key string, limit int64) *reel {
	name := filepath.Join(dir, key+".json")
	data, err := os.ReadFile(name)
	if err != nil {
		return nil
	}
	r := &reel{index: name}
	if json.Unmarshal(data, r) != nil || !dataName.MatchString(r.Name) || r.Size <= 0 || r.Size > limit || int64(len(r.Have)) != (r.Size+chunk-1)/chunk {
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

// The data reaches disk before its bit can appear in any index. A new
// rendition always gets a new file, even if a previous write was cut short.
func (r *reel) write(i int, data []byte) error {
	if _, err := r.file.WriteAt(data, int64(i)*chunk); err != nil {
		return err
	}
	if err := r.file.Sync(); err != nil {
		return err
	}
	r.Have[i] = 1
	if err := r.save(); err != nil {
		r.Have[i] = 0
		return err
	}
	r.remaining--
	return nil
}

func (r *reel) save() error {
	tmp := r.index + ".tmp"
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
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(tmp, r.index)
}

func (r *reel) watch() error {
	r.Watched = time.Now().UnixNano()
	return r.save()
}
