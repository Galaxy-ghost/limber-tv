package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

type turn struct {
	From string `json:"from"`
	Text string `json:"text"`
}

type conversation struct {
	Turns []turn `json:"turns"`
	Today *struct {
		Minutes *int `json:"minutes"`
		Days    *int `json:"days"`
	} `json:"today"`
	Script string `json:"script"`
}

type start struct {
	Routine string `json:"routine"`
	Seated  *bool  `json:"seated"`
}

type choice struct {
	Text  string `json:"text"`
	Start *start `json:"start,omitempty"`
}

type answer struct {
	Say     string   `json:"say"`
	Choices []choice `json:"choices"`
}

// The local speaker owns the audio route. This lookup must not wait for synthesis.
type Speaker interface {
	VoiceURL(text string) string
}

func strictJSON(data []byte, v any) bool {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	return utf8.Valid(data) && decoder.Decode(v) == nil && decoder.Decode(new(any)) == io.EOF
}

func (c *conversation) valid() bool {
	if c.Turns == nil || (c.Script != "hans" && c.Script != "hant") {
		return false
	}
	if c.Today == nil || c.Today.Minutes == nil || c.Today.Days == nil || *c.Today.Minutes < 0 || *c.Today.Days < 0 {
		return false
	}
	for _, t := range c.Turns {
		if (t.From != "me" && t.From != "friend") || strings.TrimSpace(t.Text) == "" || utf8.RuneCountInString(t.Text) > 160 {
			return false
		}
	}
	return true
}

type quota struct {
	until time.Time
	used  int
}

type companion struct {
	model   ark
	speaker Speaker
	slots   chan struct{}
	mu      sync.Mutex
	clients map[string]quota
}

func (c *companion) allow(remote string) bool {
	ip, _, _ := net.SplitHostPort(remote)
	now := time.Now()
	c.mu.Lock()
	defer c.mu.Unlock()
	q := c.clients[ip]
	if !now.Before(q.until) {
		if len(c.clients) >= 256 {
			for key, item := range c.clients {
				if !now.Before(item.until) {
					delete(c.clients, key)
				}
			}
			if len(c.clients) >= 256 {
				return false
			}
		}
		q = quota{until: now.Add(time.Minute)}
	}
	if q.used >= 20 {
		return false
	}
	q.used++
	c.clients[ip] = q
	return true
}

func apiError(w http.ResponseWriter, status int) {
	kind := "offline"
	if status == http.StatusTooManyRequests {
		kind = "busy"
	}
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]string{"error": kind})
}

func newCompanion(speaker Speaker) http.Handler {
	return &companion{model: newArk(), speaker: speaker, slots: make(chan struct{}, 4), clients: make(map[string]quota)}
}

func (c *companion) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	on := c.model.key != ""
	if r.Method == http.MethodGet {
		json.NewEncoder(w).Encode(map[string]bool{"on": on})
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "GET, POST")
		apiError(w, http.StatusMethodNotAllowed)
		return
	}
	if !on {
		apiError(w, http.StatusServiceUnavailable)
		return
	}
	if http.NewCrossOriginProtection().Check(r) != nil {
		apiError(w, http.StatusForbidden)
		return
	}
	if !c.allow(r.RemoteAddr) {
		apiError(w, http.StatusTooManyRequests)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 7*time.Second)
	defer cancel()
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 12<<10))
	var oversized *http.MaxBytesError
	if errors.As(err, &oversized) {
		apiError(w, http.StatusRequestEntityTooLarge)
		return
	}
	var input conversation
	if err != nil || !strictJSON(data, &input) || !input.valid() {
		apiError(w, http.StatusBadRequest)
		return
	}
	if n := len(input.Turns); n > 12 {
		input.Turns = input.Turns[n-12:]
	}

	reply, local := safetyReply(input)
	if !local {
		select {
		case c.slots <- struct{}{}:
			defer func() { <-c.slots }()
		default:
			apiError(w, http.StatusTooManyRequests)
			return
		}
		var status int
		reply, status = c.model.chat(ctx, input)
		if status != http.StatusOK {
			apiError(w, status)
			return
		}
	}
	var voice string
	if c.speaker != nil {
		voice = c.speaker.VoiceURL(reply.Say)
	}
	json.NewEncoder(w).Encode(struct {
		answer
		Voice string `json:"voice,omitempty"`
	}{reply, voice})
}
