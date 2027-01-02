package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

func TestMenuImport(t *testing.T) {
	const markup = `<script type="application/ld+json">{"@graph":[
 {"@type":"Restaurant","name":"Example Smoothies"},
 {"@type":["Product","Thing"],"name":"Vanilla Shake","nutrition":{"@id":"#facts"},"description":"unused"},
 {"@id":"#facts","@type":"NutritionInformation","servingSize":"20 oz","calories":"220 cal","proteinContent":"45 g","fatContent":"2.5g","saturatedFatContent":"1 g","sodiumContent":"400 mg","fiberContent":"1 g","carbohydrateContent":"3 g","sugarContent":"1 g","cholesterolContent":"15 mg","image":"unused"}
 ]}</script>`
	client := &http.Client{Transport: photoRoundTrip(func(req *http.Request) (*http.Response, error) {
		if req.Method != "GET" || req.Header.Get("Cookie") != "" || req.Header.Get("Authorization") != "" || req.Header.Get("X-Account") != "" {
			t.Fatal("forwarded account information")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(markup))}, nil
	})}
	req := httptest.NewRequest("POST", "/api/nutrition/menu", strings.NewReader(`{"url":"https://example.org/drinks/vanilla?unused"}`))
	req.Header.Set("Cookie", "private")
	req.Header.Set("Authorization", "private")
	req.Header.Set("X-Account", "private")
	w := httptest.NewRecorder()
	importNutritionPage(w, req, client, "menu", menuDocument)
	var servings []menuServing
	if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" || strings.Contains(w.Body.String(), "unused") || json.Unmarshal(w.Body.Bytes(), &servings) != nil {
		t.Fatal(w.Code, w.Body.String())
	}
	want := []menuServing{{"Vanilla Shake", "Example Smoothies", "20 oz", map[string]float64{"calories": 220, "carbs": 3, "protein": 45, "fat": 2.5, "fiber": 1}, map[string]float64{"saturatedFat": 1, "sugar": 1, "sodium": 400, "cholesterol": 15}}}
	if !reflect.DeepEqual(servings, want) {
		t.Fatal(servings)
	}
}

func TestMenuChoicesAndUnits(t *testing.T) {
	menu := menuDocument([]byte(`{"@type":"Menu","hasMenuSection":{"hasMenuItem":[
 {"@type":"https://schema.org/MenuItem","name":"Soup","nutrition":[{"servingSize":"cup","calories":"98 kcal","fatContent":"1 mg","sodiumContent":"0 mg"},{"servingSize":"bowl","calories":"180 Calories","proteinContent":"<1 g"}]},
 {"@type":"MenuItem","name":"Salad","nutrition":{"servingSize":"1 plate","proteinContent":"4g","fatContent":"3 g","carbohydrateContent":"15%"}}
 ]}}`))
	if menu == nil || len(*menu) != 3 {
		t.Fatal("menu choices lost")
	}
	a, b, c := (*menu)[0], (*menu)[1], (*menu)[2]
	if a.Portion != "cup" || a.Nutrients["calories"] != 98 || len(a.Nutrients) != 1 || len(a.MenuFacts) != 1 || b.Nutrients["calories"] != 180 || len(b.Nutrients) != 1 || c.Name != "Salad" || len(c.Nutrients) != 2 {
		t.Fatal(menu)
	}
	for _, bad := range []string{`{"@type":"Recipe","nutrition":{"calories":"200 kcal"}}`, `{"@type":"Product","nutrition":{"@id":"https://example.org/elsewhere"}}`, `{"@type":"MenuItem","nutrition":{"calories":"220 kJ","proteinContent":"25%","fatContent":"1-3g"}}`, `<script>{"@type":"Product","nutrition":{"calories":"100 kcal"}}</script>`} {
		if menuDocument([]byte(bad)) != nil {
			t.Error("unsupported data accepted")
		}
	}
}

func TestSavedMenuFacts(t *testing.T) {
	food := obj{"name": "Soup", "portion": "cup", "servings": 1.0, "nutrients": obj{"calories": 98.0}, "menuFacts": obj{"sodium": 0.0, "sugar": 1.0}}
	if !validSavedFoods([]any{food}) {
		t.Fatal("valid published facts lost")
	}
	for _, bad := range []any{obj{}, obj{"protein": 3.0}, obj{"sodium": -1.0}, obj{"sugar": "1 g"}, obj{"cholesterol": 1000001.0}} {
		food["menuFacts"] = bad
		if validSavedFoods([]any{food}) {
			t.Error("invalid facts accepted", bad)
		}
	}
}

func TestPublishedCupSizes(t *testing.T) {
	// The same recipe can be served over different quantities of ice.
	const page = `<script type="application/ld+json">{"@type":"Product","name":"Shake","nutrition":{"servingSize":"20 oz","calories":"220 cal","proteinContent":"45 g"}}</script>
 <script type="application/json" id="__NEXT_DATA__">{"props":{"pageProps":{"smoothie":{"title":"Shake","nutritionInfoSmoothieEnhancer":{"nutritionInfo":[{"servingSize":20,"calories":220,"protein":"45"},{"servingSize":32,"calories":220,"protein":"45"},{"servingSize":44,"calories":350,"protein":"50"}]}}}}}</script>`
	choices := menuDocument([]byte(page))
	if choices == nil || len(*choices) != 3 || (*choices)[1].Portion != "32 fl oz" || (*choices)[1].Nutrients["calories"] != 220 || (*choices)[2].Nutrients["protein"] != 50 {
		t.Fatal(choices)
	}
	for _, bad := range []string{strings.Replace(page, "220 cal", "250 cal", 1), strings.Replace(page, `"title":"Shake"`, `"title":"Other"`, 1), strings.Replace(page, "__NEXT_DATA__", "other", 1), strings.Replace(page, "Size\":32", "Size\":20", 1)} {
		if list := menuDocument([]byte(bad)); list == nil || len(*list) != 1 || (*list)[0].Portion != "20 oz" {
			t.Fatal("must retain the original when size data conflicts")
		}
	}
}

func TestFoodMeasurements(t *testing.T) {
	food := obj{"name": "Oil", "portion": "100 g", "servings": 0.05, "nutrients": obj{"fat": 100.0}, "measure": obj{"unit": "tsp", "gramsPerTsp": 5.0}}
	if !validSavedFoods([]any{food}) {
		t.Fatal("custom conversion rejected")
	}
	for _, bad := range []any{obj{"unit": "wrong"}, obj{"unit": "g", "gramsPerTsp": "5"}, obj{"unit": "tsp", "gramsPerTsp": 0.0}, obj{"unit": "cup", "extra": 1.0}} {
		food["measure"] = bad
		if validSavedFoods([]any{food}) {
			t.Error("invalid measurement accepted", bad)
		}
	}
}
