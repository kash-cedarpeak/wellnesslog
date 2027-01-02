package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/net/html"
)

// Never return the remote document, instructions, request URL or headers.
type recipeDraft struct {
	Type         string            `json:"@type"`
	Name         string            `json:"name,omitempty"`
	Yield        string            `json:"recipeYield,omitempty"`
	Ingredients  []string          `json:"recipeIngredient"`
	Instructions []string          `json:"recipeInstructions,omitempty"`
	Nutrition    map[string]string `json:"nutrition,omitempty"`
}

const recipePageLimit = 4 << 20

var recipeSlots = make(chan struct{}, 4)
var invalidRecipeURL = errors.New("expected a public HTTPS recipe URL")

func validRecipeURL(u *url.URL) bool {
	if u == nil || u.Scheme != "https" || u.User != nil || u.Opaque != "" || len(u.String()) > 3072 || (u.Port() != "" && u.Port() != "443") {
		return false
	}
	host := strings.ToLower(u.Hostname())
	if len(host) > 253 || !strings.Contains(host, ".") || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".localhost") || net.ParseIP(host) != nil {
		return false
	}
	for _, label := range strings.Split(host, ".") {
		if label == "" || len(label) > 63 || label[0] == '-' || label[len(label)-1] == '-' {
			return false
		}
		for _, c := range label {
			if !(c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '-') {
				return false
			}
		}
	}
	return true
}

// IsGlobalUnicast includes private and several special-purpose ranges.
var nonPublicNetworks = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"), netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"), netip.MustParsePrefix("192.0.2.0/24"),
	netip.MustParsePrefix("192.88.99.0/24"), netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("198.51.100.0/24"), netip.MustParsePrefix("203.0.113.0/24"),
	netip.MustParsePrefix("240.0.0.0/4"), netip.MustParsePrefix("2001::/23"),
	netip.MustParsePrefix("2001:db8::/32"), netip.MustParsePrefix("2002::/16"),
	netip.MustParsePrefix("3fff::/20"),
}

func publicRecipeIP(addr netip.Addr) bool {
	ip := addr.Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.Zone() != "" || (ip.Is6() && !netip.MustParsePrefix("2000::/3").Contains(ip)) {
		return false
	}
	for _, block := range nonPublicNetworks {
		if block.Contains(ip) {
			return false
		}
	}
	return true
}

// Check the actual addresses at dial time on every hop. Dial a checked
// address directly, keeping the hostname for TLS verification.
func dialRecipe(ctx context.Context, network, address string) (net.Conn, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	host, port, err := net.SplitHostPort(address)
	if err != nil || port != "443" {
		return nil, invalidRecipeURL
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host+".")
	if err != nil || len(ips) == 0 {
		return nil, invalidRecipeURL
	}
	for _, ip := range ips {
		if !publicRecipeIP(ip) {
			return nil, invalidRecipeURL
		}
	}
	d := net.Dialer{Timeout: 2 * time.Second}
	for _, ip := range ips {
		conn, err := d.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if err == nil {
			return conn, nil
		}
	}
	return nil, errors.New("unable to connect")
}

func recipeRedirect(req *http.Request, via []*http.Request) error {
	if len(via) > 3 || !validRecipeURL(req.URL) {
		return invalidRecipeURL
	}
	req.Header.Del("Referer")
	return nil
}

var recipeHTTP = &http.Client{
	Timeout: 10 * time.Second, CheckRedirect: recipeRedirect,
	Transport: &http.Transport{DialContext: dialRecipe, DisableKeepAlives: true, MaxResponseHeaderBytes: 64 << 10, TLSHandshakeTimeout: 4 * time.Second},
}

func importRecipe(w http.ResponseWriter, r *http.Request, client *http.Client) {
	importNutritionPage(w, r, client, "recipe", recipeDocument)
}

// Both imports use the same public URL checks, connection budget and size limit.
func importNutritionPage[T any](w http.ResponseWriter, r *http.Request, client *http.Client, kind string, parse func([]byte) *T) {
	w.Header().Set("Cache-Control", "no-store")
	var in struct {
		URL string `json:"url"`
	}
	if !strictJSON(http.MaxBytesReader(w, r.Body, 4096), &in) {
		w.WriteHeader(400)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, strings.TrimSpace(in.URL), nil)
	if err != nil || !validRecipeURL(req.URL) {
		w.WriteHeader(400)
		return
	}
	select {
	case recipeSlots <- struct{}{}:
		defer func() { <-recipeSlots }()
	default:
		w.WriteHeader(429)
		return
	}
	req.Header.Set("User-Agent", "WellnessLog/1.0 (user-requested "+kind+" import)")
	req.Header.Set("Accept", "text/html, application/ld+json, application/json")
	resp, err := client.Do(req)
	if err != nil {
		w.WriteHeader(502)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		w.WriteHeader(502)
		return
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, recipePageLimit+1))
	if err != nil || len(body) > recipePageLimit {
		w.WriteHeader(422)
		return
	}
	draft := parse(body)
	if draft == nil {
		w.WriteHeader(422)
		return
	}
	reply(w, draft)
}

func recipeDocument(body []byte) *recipeDraft {
	var draft *recipeDraft
	visitLinkedData(body, func(data []byte) bool {
		draft = recipeJSON(data)
		return draft != nil
	})
	return draft
}

// Only parse JSON documents and JSON-LD script blocks. Stop when visit returns true.
func visitLinkedData(body []byte, visit func([]byte) bool) {
	visitPageJSON(body, visit, nil)
}

// The menu importer can additionally read the page's inert JSON data.
// Never execute page code or follow links from the document.
func visitPageJSON(body []byte, visit func([]byte) bool, pageData func([]byte)) {
	body = bytes.TrimSpace(body)
	if len(body) == 0 {
		return
	}
	if body[0] == '[' || body[0] == '{' {
		visit(body)
		return
	}
	z := html.NewTokenizer(bytes.NewReader(body))
	for {
		switch z.Next() {
		case html.ErrorToken:
			return
		case html.StartTagToken:
			name, more := z.TagName()
			if string(name) != "script" {
				continue
			}
			var kind, id string
			for more {
				key, value, next := z.TagAttr()
				more = next
				switch string(key) {
				case "type":
					mime, _, _ := strings.Cut(string(value), ";")
					kind = strings.ToLower(strings.TrimSpace(mime))
				case "id":
					id = string(value)
				}
			}
			if kind == "application/ld+json" && z.Next() == html.TextToken && visit(z.Text()) {
				return
			}
			if pageData != nil && kind == "application/json" && id == "__NEXT_DATA__" && z.Next() == html.TextToken {
				pageData(z.Text())
			}
		}
	}
}

func recipeJSON(b []byte) *recipeDraft {
	var value any
	if json.Unmarshal(b, &value) != nil {
		return nil
	}
	return recipeNode(value, 0)
}
func recipeNode(v any, depth int) *recipeDraft {
	if depth > 8 {
		return nil
	}
	switch node := v.(type) {
	case []any:
		for _, x := range node {
			if r := recipeNode(x, depth+1); r != nil {
				return r
			}
		}
	case map[string]any:
		if schemaType(node["@type"], "Recipe") {
			lines, _ := node["recipeIngredient"].([]any)
			if len(lines) < 1 || len(lines) > 50 {
				return nil
			}
			r := &recipeDraft{Type: "Recipe", Instructions: recipeDirections(node["recipeInstructions"])}
			// Only pass the serving basis and supported label fields to the same
			// unit checker used for local JSON imports. Never copy the full object.
			if nutrition, ok := node["nutrition"].(map[string]any); ok {
				r.Nutrition = make(map[string]string)
				for _, key := range []string{"servingSize", "calories", "proteinContent", "carbohydrateContent", "fatContent", "fiberContent"} {
					if value, ok := nutrition[key].(string); ok && len(value) <= 48 && !strings.ContainsAny(value, "<>\x00") {
						r.Nutrition[key] = strings.TrimSpace(value)
					}
				}
			}
			for _, x := range lines {
				s, _ := x.(string)
				s = strings.TrimSpace(s)
				if s == "" || utf8.RuneCountInString(s) > 500 || strings.ContainsRune(s, 0) {
					return nil
				}
				r.Ingredients = append(r.Ingredients, s)
			}
			if name, ok := node["name"].(string); ok && utf8.RuneCountInString(name) <= 120 && !strings.ContainsRune(name, 0) {
				r.Name = strings.TrimSpace(name)
			}
			y := node["recipeYield"]
			if list, ok := y.([]any); ok && len(list) > 0 {
				y = list[0]
			}
			switch y.(type) {
			case float64, string:
				if s := strings.TrimSpace(fmt.Sprint(y)); len(s) <= 80 {
					r.Yield = s
				}
			}
			return r
		}
		for _, key := range []string{"@graph", "mainEntity"} {
			if r := recipeNode(node[key], depth+1); r != nil {
				return r
			}
		}
	}
	return nil
}

// Read only the ordered instructions, including nested HowToSections. Never
// forward a step's arbitrary metadata, images or links. Drop oversized lists
// as a unit rather than presenting a truncated cooking method as complete.
func recipeDirections(raw any) []string {
	var steps []string
	total := 0
	var visit func(any, int) bool
	visit = func(v any, depth int) bool {
		if depth > 12 {
			return false
		}
		switch n := v.(type) {
		case []any:
			for _, part := range n {
				if !visit(part, depth+1) {
					return false
				}
			}
		case map[string]any:
			if parts, ok := n["itemListElement"]; ok {
				first := len(steps)
				if !visit(parts, depth+1) {
					return false
				}
				heading := strings.TrimSpace(str(n["name"]))
				if first < len(steps) && heading != "" && healthText(heading, 160) {
					steps[first] = heading + " — " + steps[first]
					total += utf8.RuneCountInString(heading) + 3
					if total > 12000 || utf8.RuneCountInString(steps[first]) > 2000 {
						return false
					}
				}
				return true
			}
			if text, ok := n["text"].(string); ok {
				return visit(text, depth+1)
			}
		case string:
			step := strings.TrimSpace(n)
			if step == "" {
				return true
			}
			size := utf8.RuneCountInString(step)
			total += size
			if len(steps) >= 60 || total > 12000 || size > 2000 || strings.ContainsRune(step, 0) {
				return false
			}
			steps = append(steps, step)
		}
		return true
	}
	if !visit(raw, 0) {
		return nil
	}
	return steps
}

func schemaType(v any, name string) bool {
	values, ok := v.([]any)
	if !ok {
		values = []any{v}
	}
	for _, x := range values {
		switch x {
		case name, "https://schema.org/" + name, "http://schema.org/" + name:
			return true
		}
	}
	return false
}
