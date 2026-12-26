package main

import (
	"context"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Wait at the request body only after the handler has admitted the writer.
// Channels make saturation deterministic even on slow race-test runners.
type pausedBody struct {
	io.Reader
	once    sync.Once
	ready   chan<- struct{}
	release <-chan struct{}
}

func (b *pausedBody) Read(p []byte) (int, error) {
	b.once.Do(func() { b.ready <- struct{}{}; <-b.release })
	return b.Reader.Read(p)
}

func TestSavePressureAndRecovery(t *testing.T) {
	a, owner, token := fixture(t)
	h := a.handler()
	ctx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	key := base64.RawURLEncoding.EncodeToString(digest(owner))
	call := func(ctx context.Context, path string, body io.Reader) int {
		method := "GET"
		if body != nil {
			method = "POST"
		}
		req := httptest.NewRequestWithContext(ctx, method, path, body)
		req.Header.Set("Origin", a.origin)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Account", key)
		req.AddCookie(&http.Cookie{Name: "__Host-session", Value: token})
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code
	}
	body := func(id int) io.Reader {
		return strings.NewReader(fmt.Sprintf(`[{"kind":"wellness","id":"r%[1]d","body":{"id":"r%[1]d","date":"2024-02-29","type":"Journal","text":"synthetic"}}]`, id))
	}
	want := func(got, expected int) {
		t.Helper()
		if got != expected {
			t.Fatalf("got HTTP %d, expected %d", got, expected)
		}
	}
	// Exhaust the production-sized pool, reject work, then release every connection.
	func() {
		var held []*pgxpool.Conn
		defer func() {
			for _, c := range held {
				c.Release()
			}
		}()
		for range a.db.Config().MaxConns {
			c, err := a.db.Acquire(ctx)
			if err != nil {
				t.Fatal(err)
			}
			held = append(held, c)
		}
		deadline, stop := context.WithTimeout(ctx, 100*time.Millisecond)
		defer stop()
		want(call(deadline, "/api/save", body(0)), 503)
		if deadline.Err() != context.DeadlineExceeded {
			t.Fatal("write did not wait for the occupied pool")
		}
		want(call(ctx, "/healthz", nil), 503)
	}()
	want(call(ctx, "/healthz", nil), 204)
	// Occupy both write slots. Read traffic must still work. A third write
	// times out without a partial commit and can be retried after pressure eases.
	ready := make(chan struct{}, 2)
	release := make(chan struct{})
	resume := sync.OnceFunc(func() { close(release) })
	var workers sync.WaitGroup
	defer workers.Wait()
	defer resume()
	results := make(chan int, 2)
	for i := range 2 {
		workers.Add(1)
		go func() {
			defer workers.Done()
			results <- call(ctx, "/api/save", &pausedBody{Reader: body(i + 1), ready: ready, release: release})
		}()
	}
	for range 2 {
		select {
		case <-ready:
		case status := <-results:
			t.Fatalf("writer returned early with %d", status)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		}
	}
	want(call(ctx, "/api/list?kind=export", nil), 200)
	want(call(ctx, "/api/save", body(3)), 503)
	resume()
	for range 2 {
		want(<-results, 200)
	}
	want(call(ctx, "/api/save", body(3)), 200)
	want(call(ctx, "/api/save", body(3)), 409)
	want(call(ctx, "/healthz", nil), 204)
	var entries, history int
	if err := a.db.QueryRow(ctx, "SELECT (SELECT count(*) FROM entries WHERE owner=$1), (SELECT count(*) FROM changes WHERE owner=$1)", owner).Scan(&entries, &history); err != nil {
		t.Fatal(err)
	}
	if entries != 3 || history != 3 {
		t.Fatalf("expected one revision per successful write, got %d entries and %d revisions", entries, history)
	}

	// A short mixed burst after saturation. Gate on correctness and recovery,
	// report latency only since runner scheduling varies.
	const requests = 32
	type sample struct {
		status  int
		elapsed time.Duration
	}
	start := make(chan struct{})
	done := make(chan sample, requests)
	before := a.db.Stat().EmptyAcquireCount()
	for i := range requests {
		workers.Go(func() {
			<-start
			path := "/api/list?kind=export"
			var payload io.Reader
			if i%2 == 0 {
				path, payload = "/api/save", body(i+4)
			}
			begin := time.Now()
			code := call(ctx, path, payload)
			done <- sample{code, time.Since(begin)}
		})
	}
	close(start)
	var times []time.Duration
	for range requests {
		result := <-done
		want(result.status, 200)
		times = append(times, result.elapsed)
	}
	slices.Sort(times)
	t.Logf("%d concurrent requests, p95 %v, pool waits %d", requests, times[(95*requests-1)/100], a.db.Stat().EmptyAcquireCount()-before)
	want(call(ctx, "/healthz", nil), 204)
	if err := a.db.QueryRow(ctx, "SELECT count(*) FROM changes WHERE owner=$1", owner).Scan(&history); err != nil || history != 3+requests/2 {
		t.Fatalf("after burst: got %d revisions, error %v", history, err)
	}
}
