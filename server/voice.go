package main

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// voice reads out what this server wrote or listed itself. Each link carries its text and a signature,
// so nobody else on the network can choose the words, and nothing has to be remembered.
type voice struct {
	url    string
	secret []byte
	slot   chan struct{}
	client *http.Client
}

// newVoice returns nil when no speech service is set up. Every method accepts that nil.
func newVoice(base string) *voice {
	base = strings.TrimRight(strings.TrimSpace(base), "/")
	if base == "" {
		return nil
	}
	secret := make([]byte, 32)
	rand.Read(secret)
	return &voice{base + "/v1/audio/speech", secret, make(chan struct{}, 1), &http.Client{}}
}

func (v *voice) sign(text string) string {
	mac := hmac.New(sha256.New, v.secret)
	io.WriteString(mac, text)
	return hex.EncodeToString(mac.Sum(nil)[:16])
}

func (v *voice) link(text string) string {
	if v == nil || text == "" {
		return ""
	}
	return "/api/voice/" + v.sign(text) + "/" + url.PathEscape(text)
}

// links gives one link per sentence, so the first is heard while the next is still being made.
func (v *voice) links(text string) []spokenLine {
	if v == nil {
		return nil
	}
	var links []spokenLine
	add := func(sentence string) { links = append(links, spokenLine{sentence, v.link(sentence)}) }
	start := 0
	for i, r := range text {
		end := i + len(string(r))
		if strings.ContainsRune("。！？!?…", r) && end-start >= len("一二三四") {
			add(strings.TrimSpace(text[start:end]))
			start = end
		}
	}
	if rest := strings.TrimSpace(text[start:]); strings.Trim(rest, "。！？!?…”」’") != "" {
		add(rest)
	}
	return links
}

func (v *voice) speak(w http.ResponseWriter, r *http.Request) {
	text := r.PathValue("text")
	if v == nil || !hmac.Equal([]byte(r.PathValue("mac")), []byte(v.sign(text))) {
		http.NotFound(w, r)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()
	// The model speaks one line at a time. Waiting lines keep their order.
	select {
	case v.slot <- struct{}{}:
		defer func() { <-v.slot }()
	case <-ctx.Done():
		http.Error(w, "busy", http.StatusServiceUnavailable)
		return
	}
	take, err := v.say(ctx, text)
	if err != nil {
		log.Printf("voice: %v", err)
		http.Error(w, "no voice", http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", "audio/wav")
	w.Header().Set("Cache-Control", "private, max-age=3600, immutable")
	w.Write(take)
}

const (
	takes           = 4
	framesPerSecond = 12.5
	wavHeader       = 44
)

// say asks for another take when one is too long or too short for its words: about one take in twenty
// runs on into babble or drops the end of the line.
func (v *voice) say(ctx context.Context, text string) ([]byte, error) {
	shortest, longest := pace(text)
	for seed := range takes {
		take, err := v.take(ctx, text, seed, int(longest*framesPerSecond)+1)
		if err != nil {
			return nil, err
		}
		if length := seconds(take); length >= shortest && length <= longest {
			return take, nil
		}
	}
	return nil, fmt.Errorf("no take of %d fitted its words", takes)
}

// pace gives the seconds a line may last, measured over 120 takes of lines from 2 to 21 syllables.
func pace(text string) (shortest, longest float64) {
	syllables := 0.0
	for _, r := range text {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			syllables++
		}
	}
	return 0.15 * syllables, 1.2 + 0.27*syllables
}

func seconds(wav []byte) float64 {
	if len(wav) < wavHeader {
		return 0
	}
	return float64(len(wav)-wavHeader) / float64(binary.LittleEndian.Uint32(wav[28:32]))
}

func (v *voice) take(ctx context.Context, text string, seed, frames int) ([]byte, error) {
	// A line with no closing mark is the one most often cut off.
	if last, _ := utf8.DecodeLastRuneInString(text); unicode.IsLetter(last) || unicode.IsDigit(last) {
		text += "。"
	}
	body, err := json.Marshal(map[string]any{"model": "coach", "input": text, "seed": seed, "max_tokens": frames})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, v.url, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := v.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("the service answered %d", res.StatusCode)
	}
	return io.ReadAll(io.LimitReader(res.Body, 8<<20))
}
