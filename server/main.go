package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"runtime/debug"
	"sync/atomic"
	"syscall"
	"time"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	if len(os.Args) == 2 && os.Args[1] == "healthcheck" {
		client := http.Client{Timeout: 2 * time.Second}
		res, err := client.Get("http://127.0.0.1:" + port + "/healthz")
		if err != nil || res.StatusCode != http.StatusOK {
			os.Exit(1)
		}
		res.Body.Close()
		return
	}
	debug.SetMemoryLimit(48 << 20)
	mux := http.NewServeMux()
	voice := newVoice(os.Getenv("VOICE_URL"))
	mux.Handle("/api/companion", newCompanion(voice))
	mux.HandleFunc("GET /api/voice/{mac}/{text}", voice.speak)
	dir := os.Getenv("VIDEOS_DIR")
	if dir == "" {
		dir = "videos"
	}
	videos := videoLibrary{dir, voice}
	films := newFilms(videos)
	mux.HandleFunc("GET /api/films", films.list)
	mux.HandleFunc("GET /films/{id}", films.stream)
	mux.HandleFunc("GET /videos/{name}", videos.stream)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { fmt.Fprintln(w, "ok") })
	mux.HandleFunc("/", assets())
	var connections atomic.Int32
	server := &http.Server{
		Handler:           secure(mux),
		ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout:       5 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       45 * time.Second,
		MaxHeaderBytes:    16 << 10,
		ConnState: func(c net.Conn, state http.ConnState) {
			switch state {
			case http.StateNew:
				if connections.Add(1) > 96 {
					c.Close()
				}
			case http.StateClosed:
				connections.Add(-1)
			}
		},
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	listener, err := net.Listen("tcp", ":"+port)
	if err != nil {
		log.Fatal(err)
	}
	announce(port)
	go func() {
		if err := server.Serve(listener); err != http.ErrServerClosed {
			log.Fatal(err)
		}
	}()
	<-ctx.Done()
	shutdown, cancel := context.WithTimeout(context.Background(), 9*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdown); err != nil {
		log.Print(err)
	}
}

// A container only sees its own private address, which no TV can reach.
func announce(port string) {
	if os.Getenv("CONTAINER") != "" {
		log.Print("已就绪。电视打开 http://这台电脑的局域网地址:端口/")
		return
	}
	addrs, _ := net.InterfaceAddrs()
	for _, addr := range addrs {
		ip, _, err := net.ParseCIDR(addr.String())
		if err == nil && ip.To4() != nil && ip.IsPrivate() {
			log.Printf("电视打开 http://%s:%s/", ip, port)
		}
	}
	log.Printf("本机打开 http://localhost:%s/", port)
}

func secure(next http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recover() != nil {
				log.Print("request failed")
				if r.URL.Path == "/api/companion" {
					apiError(w, http.StatusInternalServerError)
					return
				}
				http.Error(w, "internal error", http.StatusInternalServerError)
			}
		}()
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
		next.ServeHTTP(w, r)
	}
}
