package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strings"
)

type ark struct {
	key, model, url string
	client          *http.Client
}

func newArk() ark {
	base := strings.TrimSpace(os.Getenv("ARK_BASE_URL"))
	if base == "" {
		base = "https://ark.cn-beijing.volces.com/api/v3"
	}
	model := strings.TrimSpace(os.Getenv("ARK_MODEL"))
	if model == "" {
		model = "doubao-seed-2-2-turbo-261215"
	}
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.MaxResponseHeaderBytes = 16 << 10
	client := &http.Client{
		Transport:     transport,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	return ark{strings.TrimSpace(os.Getenv("ARK_API_KEY")), model, strings.TrimRight(base, "/") + "/chat/completions", client}
}

type message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type completion struct {
	Choices []struct {
		Message message `json:"message"`
		Finish  string  `json:"finish_reason"`
	} `json:"choices"`
}

func (a ark) chat(ctx context.Context, c conversation) (answer, int) {
	data, _ := json.Marshal(c)
	instruction := prompt
	for range 2 {
		messages := []message{{"system", instruction}, {"user", string(data)}}
		reply, status := a.complete(ctx, messages)
		if ctx.Err() != nil {
			break
		}
		if status != http.StatusOK {
			return reply, status
		}
		if reply.valid() {
			return reply.settled(c), status
		}
		instruction += "\n刚才的回答未通过校验。请重新生成，严格遵守 JSON 格式、长度、动作和安全限制，不要附加说明。"
	}
	return fallback(c), http.StatusOK
}

func (a ark) complete(ctx context.Context, messages []message) (answer, int) {
	body, _ := json.Marshal(map[string]any{
		"model": a.model, "messages": messages, "max_completion_tokens": 384,
		"thinking":        map[string]string{"type": "disabled"},
		"response_format": map[string]string{"type": "json_object"},
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.url, bytes.NewReader(body))
	if err != nil {
		return answer{}, http.StatusBadGateway
	}
	req.Header.Set("Authorization", "Bearer "+a.key)
	req.Header.Set("Content-Type", "application/json")
	res, err := a.client.Do(req)
	if err != nil {
		return answer{}, http.StatusBadGateway
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusTooManyRequests {
		return answer{}, http.StatusTooManyRequests
	}
	if res.StatusCode != http.StatusOK {
		return answer{}, http.StatusBadGateway
	}

	const limit = 32 << 10
	data, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	var wire completion
	if err != nil || len(data) > limit || json.Unmarshal(data, &wire) != nil || len(wire.Choices) != 1 {
		return answer{}, http.StatusOK
	}
	first := wire.Choices[0]
	var reply answer
	if (first.Finish != "" && first.Finish != "stop") || !strictJSON([]byte(first.Message.Content), &reply) {
		return answer{}, http.StatusOK
	}
	return reply, http.StatusOK
}
