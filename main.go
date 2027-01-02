package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/oschwald/geoip2-golang"
	"golang.org/x/oauth2"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/mail"
	"net/url"
	"os"
	"os/signal"
	"regexp"
	"strings"
	"sync"
	"syscall"
	"time"
)

//go:embed dist schema.sql
var files embed.FS

type app struct {
	photos        *photoService
	oura          *ouraPilot
	db            *pgxpool.Pool
	origin        string
	oauth         oauth2.Config
	provider      *oidc.Provider
	verifier      *oidc.IDTokenVerifier
	allowedEmails map[string]bool
	geo           *geoip2.Reader
	mu            sync.Mutex
	counters      map[string]*counter
}

func digest(s string) []byte { x := sha256.Sum256([]byte(s)); return x[:] }
func random() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}
func env(key string) string {
	v := os.Getenv(key)
	if v == "" {
		log.Fatal("Missing " + key)
	}
	return v
}
func must(e error) {
	if e != nil {
		log.Fatal(e)
	}
}
func pool(ctx context.Context, dsn string) (*pgxpool.Pool, error) {
	cfg, e := pgxpool.ParseConfig(dsn)
	if e != nil {
		return nil, e
	}
	cfg.MaxConns = 4
	cfg.MinConns = 0
	cfg.MaxConnIdleTime = 3 * time.Minute
	cfg.ConnConfig.RuntimeParams["statement_timeout"] = "12000"
	return pgxpool.NewWithConfig(ctx, cfg)
}

type googleClaims struct {
	Email        string `json:"email"`
	Verified     bool   `json:"email_verified"`
	HostedDomain string `json:"hd"`
}

func signupPolicy(lookup func(string) (string, bool)) (map[string]bool, error) {
	list, restricted := lookup("GOOGLE_ALLOWED_EMAILS")
	open, configured := lookup("GOOGLE_OPEN_SIGNUP")
	if configured && (open != "true" || restricted) {
		return nil, errors.New("choose GOOGLE_ALLOWED_EMAILS or GOOGLE_OPEN_SIGNUP=true")
	}
	if restricted {
		return googleAllowlist(list)
	}
	// Preserve existing pre-beta.6 servers configured without an allowlist.
	return nil, nil
}

func googleAllowlist(value string) (map[string]bool, error) {
	allowed := make(map[string]bool)
	for _, entry := range strings.Split(value, ",") {
		email := strings.TrimSpace(entry)
		addr, err := mail.ParseAddress(email)
		if err != nil || addr.Address != email {
			return nil, errors.New("GOOGLE_ALLOWED_EMAILS requires comma-separated email addresses")
		}
		allowed[strings.ToLower(email)] = true
	}
	return allowed, nil
}

func (a *app) permitsGoogleLogin(c googleClaims) bool {
	if !c.Verified {
		return false
	}
	if a.allowedEmails == nil {
		return true
	}
	// Google may have verified a third-party mailbox only at account creation.
	return c.authoritative() && a.allowedEmails[strings.ToLower(c.Email)]
}

func (c googleClaims) authoritative() bool {
	return c.Verified && c.Email != "" && (strings.HasSuffix(strings.ToLower(c.Email), "@gmail.com") || c.HostedDomain != "")
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	db, e := pool(ctx, env("DATABASE_URL"))
	must(e)
	defer db.Close()
	must(db.Ping(ctx))
	if len(os.Args) == 2 && os.Args[1] == "oura-erase" {
		keys, err := recoveryStore()
		must(err)
		account := os.Getenv("OURA_ERASE_ACCOUNT")
		id, err := base64.RawURLEncoding.DecodeString(account)
		if err != nil || len(id) != 32 || base64.RawURLEncoding.EncodeToString(id) != account {
			log.Fatal("Set OURA_ERASE_ACCOUNT to the verified account identifier")
		}
		var found bool
		must(db.QueryRow(ctx, "SELECT EXISTS(SELECT FROM oura_connections WHERE account=$1)", account).Scan(&found))
		if !found {
			log.Fatal("No matching Oura history found")
		}
		s := ouraSync{db: db, keys: keys}
		if err = s.erase(ctx, account); err != nil {
			log.Fatal("Oura deletion incomplete. Check key retirement and retry.")
		}
		log.Print("Oura history erased and key retirement confirmed.")
		return
	}
	if len(os.Args) > 1 && (os.Args[1] == "oura-restore" || os.Args[1] == "oura-protect") {
		keys, err := recoveryStore()
		must(err)
		if os.Args[1] == "oura-protect" {
			if keys == nil || protectHistory(ctx, db, keys) != nil {
				log.Fatal("Could not protect Oura history. Check the live key directory and database.")
			}
			log.Print("Oura history prepared for backup.")
		} else {
			if err = restoreOura(ctx, db, keys); err != nil {
				log.Fatal("Oura restore failed. Check the isolated database and current recovery keys.")
			}
			log.Print("Oura recovery complete. Restored histories remain disconnected.")
		}
		return
	}
	if len(os.Args) > 1 && os.Args[1] == "migrate" {
		schema, _ := files.ReadFile("schema.sql")
		_, e = db.Exec(ctx, string(schema))
		must(e)
		return
	}
	origin := env("ORIGIN")
	u, e := url.Parse(origin)
	if e != nil || u.Scheme != "https" || u.Host == "" || origin != "https://"+u.Host {
		log.Fatal("Use https://domain without trailing slash")
	}
	id := env("GOOGLE_CLIENT_ID")
	http.DefaultClient.Timeout = 12 * time.Second
	provider, e := oidc.NewProvider(ctx, "https://accounts.google.com")
	must(e)
	a := &app{
		photos: photoServiceFor(os.Getenv("WELLNESSLOG_MEAL_API_KEY")),
		db:     db, origin: origin, provider: provider,
		oauth: oauth2.Config{
			ClientID: id, ClientSecret: env("GOOGLE_CLIENT_SECRET"), Endpoint: provider.Endpoint(),
			Scopes:      []string{oidc.ScopeOpenID, "email", "profile"},
			RedirectURL: origin + "/auth/callback",
		},
		verifier: provider.Verifier(&oidc.Config{ClientID: id}),
	}
	a.oura, e = configureOura(origin)
	must(e)
	a.allowedEmails, e = signupPolicy(os.LookupEnv)
	must(e)
	if path := os.Getenv("COUNTRY_DB"); path != "" {
		a.geo, e = geoip2.Open(path)
		must(e)
		defer a.geo.Close()
	} else {
		log.Print("Country filtering inactive: COUNTRY_DB unset")
	}
	if a.oura != nil {
		a.oura.syncer, e = newOuraSync(a.db)
		if e != nil {
			log.Print("Oura sync disabled: check the sync key")
		}
		if a.oura.syncer != nil {
			var pending bool
			must(db.QueryRow(ctx, `SELECT EXISTS(SELECT FROM oura_archive a WHERE NOT EXISTS
     (SELECT FROM oura_connections c WHERE c.recovery_id=a.key_id))`).Scan(&pending))
			if pending {
				log.Fatal("Restore Oura history offline with oura-restore before starting sync.")
			}
			go a.oura.syncer.run(ctx, a.oura)
		}
	}
	s := http.Server{Addr: "127.0.0.1:8787", Handler: a.handler(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 32768}
	go func() {
		if e := s.ListenAndServe(); !errors.Is(e, http.ErrServerClosed) {
			log.Fatal(e)
		}
	}()
	log.Print("WellnessLog listening on loopback")
	tick := time.NewTicker(time.Hour)
	defer tick.Stop()
	for {
		select {
		case <-tick.C:
			db.Exec(ctx, "DELETE FROM login_sessions WHERE expires<=now()")
			if _, err := db.Exec(ctx, expireLegacyForms); err != nil {
				log.Print("Could not expire legacy form data")
			}
		case <-ctx.Done():
			c, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			s.Shutdown(c)
			return
		}
	}
}

// Older installations may still hold submissions subject to the original
// 30-day limit. Fresh installations need neither table.
const expireLegacyForms = `DO $$ BEGIN
		IF to_regclass('beta_requests') IS NOT NULL THEN
			DELETE FROM beta_requests WHERE requested_at <= now() - interval '30 days';
		END IF;
		IF to_regclass('contact_messages') IS NOT NULL THEN
			DELETE FROM contact_messages WHERE received_at <= now() - interval '30 days';
		END IF;
	END $$`

func cookie(w http.ResponseWriter, name, value string, ttl int) {
	http.SetCookie(w, &http.Cookie{Name: "__Host-" + name, Value: value, Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode, Path: "/", MaxAge: ttl})
}
func (a *app) login(w http.ResponseWriter, r *http.Request) {
	state, nonce, pkce := random(), random(), oauth2.GenerateVerifier()
	options := []oauth2.AuthCodeOption{oidc.Nonce(nonce), oauth2.S256ChallengeOption(pkce)}
	cookie(w, "login", state+"."+nonce+"."+pkce, 600)
	http.Redirect(w, r, a.oauth.AuthCodeURL(state, options...), http.StatusFound)
}

func (a *app) callback(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	state := q.Get("state")
	fail := func() { http.Redirect(w, r, "/signin?failed=1", http.StatusSeeOther) }
	c, e := r.Cookie("__Host-login")
	cookie(w, "login", "", -1)
	if e != nil {
		fail()
		return
	}
	p := strings.Split(c.Value, ".")
	if len(p) != 3 || state == "" || subtle.ConstantTimeCompare([]byte(p[0]), []byte(state)) != 1 || q.Get("code") == "" {
		fail()
		return
	}
	t, e := a.oauth.Exchange(r.Context(), q.Get("code"), oauth2.VerifierOption(p[2]))
	if e != nil {
		fail()
		return
	}
	raw, _ := t.Extra("id_token").(string)
	token, e := a.verifier.Verify(r.Context(), raw)
	if e != nil || token.Nonce != p[1] || token.Subject == "" {
		fail()
		return
	}
	var claims struct {
		googleClaims
		Name string `json:"name"`
	}
	if token.Claims(&claims) != nil {
		fail()
		return
	}
	if !a.permitsGoogleLogin(claims.googleClaims) {
		fail()
		return
	}
	// Google can omit the name from the ID token. Never use it for authorization.
	name := strings.TrimSpace(claims.Name)
	if name == "" {
		info, err := a.provider.UserInfo(r.Context(), oauth2.StaticTokenSource(t))
		if err == nil && info.Subject == token.Subject {
			var profile struct{ Name string }
			if info.Claims(&profile) == nil {
				name = strings.TrimSpace(profile.Name)
			}
		}
	}
	session := random()
	_, e = a.db.Exec(r.Context(), "INSERT INTO login_sessions(token,owner,expires,display_name) VALUES($1,$2,now()+interval '14 days',left($3,50))", digest(session), "google:"+token.Subject, name)
	if e != nil {
		fail()
		return
	}
	cookie(w, "session", session, 14*86400)
	http.Redirect(w, r, "/", 303)
}

type counter struct {
	start, until time.Time
	hits, probes int
}

var probe = regexp.MustCompile(`(?i)(^|/)(\.env[^/]*|\.git|\.svn|\.aws|wp-admin|wp-content|phpmyadmin|[^/]+\.php|server-status|actuator)(/|$)`)

func (a *app) guard(r *http.Request) int {
	// Only Caddy can reach this loopback listener on a dedicated server.
	ip := r.Header.Get("X-Real-IP")
	if net.ParseIP(ip) == nil {
		ip, _, _ = net.SplitHostPort(r.RemoteAddr)
	}
	if a.geo != nil {
		rec, e := a.geo.Country(net.ParseIP(ip))
		if e == nil {
			switch rec.Country.IsoCode {
			case "CN", "RU", "IR", "KP":
				return 403
			}
		}
	}
	now := time.Now()
	a.mu.Lock()
	defer a.mu.Unlock()
	key := ip
	limit := 900
	period := time.Minute
	if strings.HasPrefix(r.URL.Path, "/api/") {
		key += "/api"
		limit = 100
		period = 10 * time.Second
	}
	global := a.counters[ip]
	if global != nil && global.until.After(now) {
		return 429
	}
	c := a.counters[key]
	if c == nil || now.Sub(c.start) >= period {
		if len(a.counters) >= 8192 {
			for k, v := range a.counters {
				if now.Sub(v.start) > time.Minute && !now.Before(v.until) {
					delete(a.counters, k)
				}
			}
			if len(a.counters) >= 8192 {
				return 429
			}
		}
		c = &counter{start: now}
		a.counters[key] = c
	}
	c.hits++
	if c.hits > limit {
		return 429
	}
	if probe.MatchString(r.URL.Path) {
		c.probes++
		if c.probes >= 6 {
			c.until = now.Add(5 * time.Minute)
			a.counters[ip] = c
		}
		return 403
	}
	return 0
}
func (a *app) handler() http.Handler {
	a.counters = make(map[string]*counter)
	slots := make(chan struct{}, 2)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /auth/oura/callback", a.ouraCallback)
	mux.HandleFunc("GET /auth/google", a.login)
	mux.HandleFunc("GET /auth/callback", a.callback)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		// Readiness must also fail when a migration is missing. LIMIT 0 reads no records.
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		_, err := a.db.Exec(ctx, `SELECT login_sessions.display_name, entries.body, changes.undo, journal_usage.live_bytes,
			meal_scan_usage.account, meal_scan_usage.scan_day, meal_scan_usage.attempts
			FROM login_sessions, entries, changes, journal_usage, meal_scan_usage LIMIT 0`)
		if err != nil {
			w.WriteHeader(503)
			return
		}
		w.WriteHeader(204)
	})
	mux.HandleFunc("GET /api/", a.api)
	mux.HandleFunc("POST /api/", a.api)
	dist, _ := fs.Sub(files, "dist")
	static := http.FileServerFS(dist)
	signIn, err := files.ReadFile("dist/signin.html")
	must(err)
	shell, err := files.ReadFile("dist/index.html")
	must(err)
	page := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		// A cookie selects the shell only. The API validates the session.
		if _, err := r.Cookie("__Host-session"); r.URL.Path == "/" && err == nil {
			w.Write(shell)
			return
		}
		w.Write(signIn)
	}
	mux.HandleFunc("GET /{$}", page)
	mux.HandleFunc("GET /signin", page)
	mux.HandleFunc("GET /robots.txt", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Write([]byte("User-agent: *\nDisallow: /\n"))
	})
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/") || strings.HasSuffix(r.URL.Path, ".html") {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "public,max-age=3600")
		// Only the bundled OCR worker needs to compile WebAssembly.
		if strings.HasPrefix(r.URL.Path, "/assets/worker.min-") && strings.HasSuffix(r.URL.Path, ".js") {
			w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
		}
		static.ServeHTTP(w, r)
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Cache-Control", "private,no-store")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://world.openfoodfacts.org/api/v2/product/; img-src 'self' data: https://i.ytimg.com/vi/; media-src 'none'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
		h.Set("X-Robots-Tag", "noindex")
		if code := a.guard(r); code != 0 {
			w.WriteHeader(code)
			return
		}
		if r.Method == "POST" && r.URL.Path == "/api/save" {
			select {
			case slots <- struct{}{}:
				defer func() { <-slots }()
			case <-r.Context().Done():
				return
			case <-time.After(4 * time.Second):
				w.WriteHeader(503)
				return
			}
		}
		mux.ServeHTTP(w, r)
	})
}
func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}
func (a *app) api(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Sec-Fetch-Site") == "cross-site" || (r.Method != "GET" && (r.Header.Get("Origin") != a.origin || r.Header.Get("Content-Type") != "application/json")) {
		w.WriteHeader(403)
		return
	}
	c, e := r.Cookie("__Host-session")
	if e != nil {
		w.WriteHeader(401)
		return
	}
	ctx := r.Context()
	var owner, name string
	e = a.db.QueryRow(ctx, "SELECT owner,coalesce(display_name,'') FROM login_sessions WHERE token=$1 AND expires>now()", digest(c.Value)).Scan(&owner, &name)
	if errors.Is(e, pgx.ErrNoRows) {
		w.WriteHeader(401)
		return
	}
	if e != nil {
		w.WriteHeader(503)
		return
	}
	key := base64.RawURLEncoding.EncodeToString(digest(owner))
	if r.URL.Path == "/api/me" && r.Method == "GET" {
		if r.URL.Query().Get("profile") == "1" {
			profile := obj{"account": key, "name": name}
			if a.photos != nil {
				profile["mealScan"] = true
			}
			if a.oura.enabled(key) {
				profile["oura"] = true
				if a.oura.syncer != nil {
					profile["ouraSync"] = true
				}
			}
			reply(w, profile)
		} else {
			reply(w, key)
		}
		return
	}
	if r.Header.Get("X-Account") != key {
		w.WriteHeader(403)
		return
	}
	var out any
	switch r.Method + " " + r.URL.Path {
	case "POST /api/oura/start", "POST /api/oura/preview", "POST /api/oura/link", "POST /api/oura/connect",
		"GET /api/oura/sleep", "POST /api/oura/sync", "POST /api/oura/pause", "POST /api/oura/disconnect":
		if !a.oura.enabled(key) {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		a.oura.serve(w, r, c.Value)
		return
	case "POST /api/nutrition/menu":
		importNutritionPage(w, r, recipeHTTP, "menu", menuDocument)
		return
	case "POST /api/nutrition/recipe":
		importRecipe(w, r, recipeHTTP)
		return
	case "POST /api/nutrition/refine":
		a.refineMeal(w, r, key)
		return
	case "POST /api/nutrition/scan":
		a.scanMeal(w, r, key)
		return
	case "POST /api/logout":
		if a.oura.enabled(key) {
			a.oura.clear(c.Value)
		}
		_, e = a.db.Exec(ctx, "DELETE FROM login_sessions WHERE token=$1", digest(c.Value))
		cookie(w, "session", "", -1)
	case "POST /api/save":
		var list []mutation
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<20))
		dec.DisallowUnknownFields()
		if dec.Decode(&list) != nil || len(list) == 0 || len(list) > 15000 {
			w.WriteHeader(400)
			return
		}
		out, e = a.save(ctx, owner, list)
	case "GET /api/list":
		out, e = a.list(ctx, owner, r.URL.Query())
	case "GET /api/usage":
		var current, history int64
		e = a.db.QueryRow(ctx, "SELECT live_bytes,history_bytes FROM journal_usage WHERE owner=$1", owner).Scan(&current, &history)
		out = obj{"current": current, "history": history}
	case "GET /api/stats":
		out, e = a.stats(ctx, owner, r.URL.Query().Get("today"))
	default:
		w.WriteHeader(405)
		return
	}
	if e != nil {
		var dbErr *pgconn.PgError
		switch {
		case errors.As(e, &dbErr) && dbErr.Code == "P1001":
			w.WriteHeader(413)
		case errors.Is(e, conflict):
			w.WriteHeader(409)
		case errors.Is(e, invalid):
			w.WriteHeader(400)
		default:
			log.Printf("database operation failed: %T", e)
			w.WriteHeader(503)
		}
		return
	}
	reply(w, out)
}
