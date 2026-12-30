package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"net/url"
	"strings"
	"testing"
)

func TestRecipeDirections(t *testing.T) {
	d := recipeJSON([]byte(`{"@type":"Recipe","recipeIngredient":["rice"],"recipeInstructions":[{"@type":"HowToSection","itemListElement":[{"@type":"HowToStep","text":"Rinse.","image":"unused","url":"https://unused.example/"},{"text":" Cook. "}]}, "Serve."]}`))
	if d == nil || strings.Join(d.Instructions, " ") != "Rinse. Cook. Serve." {
		t.Fatalf("lost ordered steps: %+v", d)
	}
	if recipeDirections([]any{"ok", strings.Repeat("a", 2001)}) != nil {
		t.Fatal("truncated method")
	}
}

func TestRecipeNutritionFields(t *testing.T) {
	d := recipeJSON([]byte(`{"@type":"Recipe","recipeYield":["5","5 servings"],"recipeIngredient":["1/4 cup dal"],"nutrition":{"@type":"NutritionInformation","servingSize":"1 serving","calories":"385 kcal","proteinContent":"25 g","fatContent":"19 g","carbohydrateContent":"29 g","fiberContent":"8 g","image":"unused","url":"unused"}}`))
	if d == nil || d.Yield != "5" || len(d.Nutrition) != 6 || d.Nutrition["servingSize"] != "1 serving" || d.Nutrition["calories"] != "385 kcal" {
		t.Fatalf("unexpected label fields: %+v", d)
	}
}

func TestRecipeDraft(t *testing.T) {
	const page = `<html><script type="application/ld+json">invalid</script>
 <script type="application/ld+json; charset=utf-8">[{"@graph":[{"@type":"Article"},{"@type":["Recipe","CreativeWork"],
 "name":"Migas","recipeYield":[4,"4 servings"],"recipeIngredient":[" 2 eggs ","1 tortilla"],"image":"private.jpg","recipeInstructions":"unused"}]}]</script></html>`
	d := recipeDocument([]byte(page))
	if d == nil || d.Name != "Migas" || d.Yield != "4" || strings.Join(d.Ingredients, ",") != "2 eggs,1 tortilla" {
		t.Fatalf("wrong draft %#v", d)
	}
	for _, s := range []string{`{}`, `{"@type":"Recipe","recipeIngredient":[]}`, `{"@type":"NewsArticle","recipeIngredient":["egg"]}`, `{"@type":"Recipe","recipeIngredient":["egg",{}]}`, `{"@type":"Recipe","recipeIngredient":["` + strings.Repeat("a", 501) + `"]}`, `{"@type":"Recipe","recipeIngredient":[` + strings.Repeat(`"1",`, 50) + `"2"]}`, `<script>{"@type":"Recipe","recipeIngredient":["egg"]}</script>`} {
		if recipeDocument([]byte(s)) != nil {
			t.Fatal("expected no draft")
		}
	}
}
func TestRecipeDestinations(t *testing.T) {
	for _, s := range []string{"http://example.com/", "file:///tmp/a", "https://localhost/", "https://my.host:8443/", "https://user@example.com/", "https://127.0.0.1", "https://[::1]", "https://intranet.local/", "https://demo.example./"} {
		u, _ := url.Parse(s)
		if validRecipeURL(u) || recipeRedirect(&http.Request{URL: u}, nil) == nil {
			t.Fatalf("accepted %q", s)
		}
	}
	for _, s := range []string{"127.0.0.1", "0.0.0.0", "10.12.0.1", "100.64.0.1", "192.0.2.1", "198.18.0.1", "169.254.169.254", "192.168.1.4", "::ffff:172.16.0.1", "::1", "fd00::8", "2001:db8::1", "2002:7f00:1::", "64:ff9b::7f00:1"} {
		if publicRecipeIP(netip.MustParseAddr(s)) {
			t.Fatalf("allowed %q", s)
		}
	}
	for _, s := range []string{"1.1.1.1", "2606:4700:4700::1111"} {
		if !publicRecipeIP(netip.MustParseAddr(s)) {
			t.Fatalf("blocked %q", s)
		}
	}
	req, _ := http.NewRequest("GET", "https://www.example.com/food", nil)
	req.Header.Set("Referer", "https://example.com/?id=1")
	if recipeRedirect(req, nil) != nil || req.Referer() != "" || recipeRedirect(req, make([]*http.Request, 4)) == nil {
		t.Fatal("redirect limit or referrer policy")
	}
}

func TestRecipeImport(t *testing.T) {
	const valid = `{"url":"https://www.example.com/migas"}`
	for _, tc := range []struct {
		input, body string
		want        int
	}{
		{`{"url":"https://user:pw@www.example.com/"}`, "", 400},
		{`{"url":"https://www.example.com","extra":true}`, "", 400},
		{valid, "<html>missing recipe</html>", 422},
		{valid, strings.Repeat("x", recipePageLimit+1), 422},
		{valid, `{"mainEntity":{"@type":"https://schema.org/Recipe","recipeIngredient":["2 eggs"],"description":"secret"}}`, 200},
	} {
		client := &http.Client{Transport: photoRoundTrip(func(req *http.Request) (*http.Response, error) {
			if tc.want == 400 || req.Method != "GET" || req.Header.Get("Cookie") != "" || req.Header.Get("X-Account") != "" || req.Header.Get("Authorization") != "" {
				t.Fatal("unexpected outbound request")
			}
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(tc.body))}, nil
		})}
		r := httptest.NewRequest("POST", "/api/nutrition/recipe", strings.NewReader(tc.input))
		r.Header.Set("X-Account", "private")
		r.Header.Set("Cookie", "private")
		r.Header.Set("Authorization", "private")
		w := httptest.NewRecorder()
		importRecipe(w, r, client)
		if w.Code != tc.want || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("status %d, want %d", w.Code, tc.want)
		}
		if w.Code == 200 && strings.TrimSpace(w.Body.String()) != `{"@type":"Recipe","recipeIngredient":["2 eggs"]}` {
			t.Fatalf("unexpected response %s", w.Body.String())
		}
	}
}
