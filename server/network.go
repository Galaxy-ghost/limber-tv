package main

import (
	"context"
	"crypto/tls"
	"net"
	"net/url"
	"time"

	"limber-up/server/internal/media"
)

// A TLS handshake to a catalogue site requires no API call, cookies or
// particular HTTP status. Even a site rate limit counts as being online.
func (s *filmStore) origins() []string {
	sites := map[string]string{"bilibili": "www.bilibili.com:443", "tangdou": "api-h5.tangdou.com:443"}
	seen := map[string]bool{}
	var hosts []string
	for _, f := range s.order {
		for _, src := range f.Sources {
			host := sites[src.Site]
			if src.Site == "url" {
				u, err := url.Parse(src.URL)
				if err != nil || u.Scheme != "https" || u.User != nil {
					continue
				}
				host = u.Host
				if u.Port() == "" {
					host = net.JoinHostPort(u.Hostname(), "443")
				}
			}
			if host != "" && !seen[host] {
				hosts = append(hosts, host)
				seen[host] = true
			}
		}
	}
	return hosts
}

func reachable(hosts []string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	ok := make(chan bool, len(hosts))
	for _, host := range hosts {
		go func() {
			conn, err := new(tls.Dialer).DialContext(ctx, "tcp", host)
			if err == nil {
				conn.Close()
			}
			ok <- err == nil
		}()
	}
	for range hosts {
		if <-ok {
			return true
		}
	}
	return false
}

func (s *filmStore) monitor() {
	hosts := s.origins()
	if len(hosts) == 0 {
		return
	}
	misses := 0
	for {
		checked := time.Now().Unix()
		if media.RecentResponse() || reachable(hosts) || media.RecentResponse() {
			misses = 0
		} else {
			misses++
		}
		online := misses < 3
		s.Lock()
		if online == s.offline {
			s.offline = !online
			s.publish()
			s.notify()
		}
		s.Unlock()
		time.Sleep(2 * time.Second)
		// One probe answers one request from the TV. After an offline boot,
		// still let the preview queue resume without a request.
		for idle := 0; s.active.Load() <= checked && (misses == 0 || !online && idle < 10); idle++ {
			time.Sleep(time.Second)
		}
	}
}
