package main

import (
	"strings"
	"testing"
)

func TestNutrientCoverageProfile(t *testing.T) {
	profile := healthFixture()
	label := obj{"name": "Whey protein", "product": "", "units": 2.0, "daily": 0.5, "nutrients": obj{"protein": 24.0}}
	saved := obj{"labels": []any{label}, "targets": obj{"protein": 90.0}}
	profile["nutrition"] = saved
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	if _, ok := profileCheckpoint(profile)["nutrition"]; ok || profile["nutrition"] == nil {
		t.Fatal("nutrition should only be kept on the live profile")
	}
	for _, bad := range []any{nil, []any{}, obj{"labels": []any{label, label}, "targets": obj{}},
		obj{"labels": []any{}, "targets": obj{"protein": -1.0}}, obj{"labels": []any{nil}, "targets": obj{}}} {
		profile["nutrition"] = bad
		if _, _, err := summary("profile", "me", profile); err == nil {
			t.Errorf("accepted invalid coverage %v", bad)
		}
	}
	for field, bad := range (obj{"units": 0.0, "daily": "2", "name": " ", "product": nil, "nutrients": obj{"unknown": 10.0}}) {
		old := label[field]
		label[field] = bad
		if validNutrition(saved) {
			t.Errorf("accepted invalid %s", field)
		}
		label[field] = old
	}
}

func TestMacroProfile(t *testing.T) {
	profile := healthFixture()
	profile["health"] = obj{"labs": []any{}, "sex": "Female", "birthYear": "1986", "activityLevel": "Low active", "heightCm": "167.64", "weightKg": "68.038855"}
	profile["nutrition"] = obj{"labels": []any{obj{"name": "Whey protein", "product": "", "daily": 1.0, "units": 1.0, "nutrients": obj{"calories": 110.0, "fat": 0.5, "protein": 25.0, "carbs": 1.0}}}}
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	for key, invalid := range (obj{"heightCm": "0", "weightKg": "-70", "sex": "", "activityLevel": "unset", "calories": 2200.0}) {
		if validHealth(obj{"labs": []any{}, key: invalid}) {
			t.Errorf("accepted invalid %s", key)
		}
	}
}

func TestHealthMacroSettings(t *testing.T) {
	values := obj{"protein": 25.0, "carbs": 50.0, "fat": 25.0, "reduction": 250.0}
	profile := healthFixture()
	profile["health"] = obj{"labs": []any{}, "macroSettings": values}
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []any{nil, []any{}, "25", obj{"protein": 20.0},
		obj{"protein": 36.0, "carbs": 44.0, "fat": 20.0, "reduction": 0.0},
		obj{"protein": 20.5, "carbs": 49.5, "fat": 30.0, "reduction": 0.0}} {
		if validHealth(obj{"labs": []any{}, "macroSettings": bad}) {
			t.Errorf("accepted invalid macro settings %v", bad)
		}
	}
	for _, cut := range []float64{525, 1000, 1067, 1250} {
		values["reduction"] = cut
		if !validMacroSettings(values) {
			t.Errorf("rejected valid reduction %v", cut)
		}
	}
	for _, bad := range []any{-25.0, 12.1, 20001.0, "250", nil} {
		values["reduction"] = bad
		if _, _, err := summary("profile", "me", profile); err == nil {
			t.Errorf("accepted invalid reduction %v", bad)
		}
	}
}

func TestSupplementIngredients(t *testing.T) {
	ingredient := obj{"name": "Cocoa flavanols", "unit": "mg", "amount": 500.0}
	label := obj{"name": "Cocoa flavanols", "product": "Example", "unit": "capsule", "units": 2.0,
		"daily": 1.0, "nutrients": obj{}, "ingredients": []any{ingredient}}
	n := obj{"labels": []any{label}}
	profile := healthFixture()
	profile["nutrition"] = n
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	for key, bad := range (obj{"unit": "", "ingredients": []any{}, "nutrients": obj{"flavanols": 500.0}}) {
		old := label[key]
		label[key] = bad
		if validNutrition(n) {
			t.Errorf("accepted invalid %s", key)
		}
		label[key] = old
	}
	for key, bad := range (obj{"unit": "%", "name": "", "amount": -1.0}) {
		old := ingredient[key]
		ingredient[key] = bad
		if validNutrition(n) {
			t.Errorf("accepted invalid ingredient %s", key)
		}
		ingredient[key] = old
	}
}

func TestPersonalFoodRestaurant(t *testing.T) {
	item := obj{"name": "Migas", "portion": "1 cup", "servings": 1.0, "nutrients": obj{"protein": 14.0}, "restaurant": "Local Cafe"}
	if !validSavedFoods([]any{item}) {
		t.Fatal("optional restaurant rejected")
	}
	for _, bad := range []any{"", " name", 123.0, nil} {
		item["restaurant"] = bad
		if validSavedFoods([]any{item}) {
			t.Fatal("invalid restaurant accepted")
		}
	}
}

func TestRecipeDetails(t *testing.T) {
	base := obj{"name": "Haleem", "makes": 5.0, "items": []any{}, "review": []any{obj{"line": "dal"}},
		"steps": []any{"Wash.", "Simmer."}, "sourceUrl": "https://food.example/dish", "notes": "Toast first."}
	profile := healthFixture()
	profile["recipes"] = []any{base}
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	for _, change := range []obj{
		{"steps": []any{nil}}, {"steps": []any{}}, {"steps": []any{""}}, {"steps": []any{strings.Repeat("a", 2001)}},
		{"notes": strings.Repeat("x", 1501)}, {"sourceUrl": "javascript:alert(1)"}, {"sourceUrl": "https://localhost"},
		{"sourceUrl": "https://name:password@food.example/"}, {"sourceUrl": "https://127.0.0.1/"}, {"extra": true},
	} {
		bad := obj{}
		for k, v := range base {
			bad[k] = v
		}
		for k, v := range change {
			bad[k] = v
		}
		if validRecipes([]any{bad}) {
			t.Fatalf("accepted %v", change)
		}
	}
}

func TestImportedRecipeStates(t *testing.T) {
	item := obj{"name": "Rice", "portion": "1 cup", "servings": 1.0, "nutrients": obj{"calories": 200.0}}
	line := obj{"line": "1/4 cup dal"}
	facts := obj{"calories": 385.0, "protein": 25.0}
	draft := obj{"name": "Soup", "makes": 4.0, "items": []any{}, "review": []any{line, item}}
	published := obj{"name": "Haleem", "makes": 5.0, "items": []any{}, "review": []any{line}, "perServing": facts}
	profile := healthFixture()
	profile["recipes"] = []any{draft, published}
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	for _, change := range []obj{
		{"review": []any{line, item}}, {"review": []any{obj{"line": "dal", "image": "bad"}}},
		{"review": []any{obj{"line": ""}}}, {"review": []any{obj{"line": strings.Repeat("a", 501)}}},
		{"review": []any{}}, {"perServing": obj{"protein": 12.0}}, {"perServing": obj{"calories": -5.0}},
		{"items": []any{item}}, {"url": "unused"}, {"review": nil},
	} {
		bad := obj{}
		for k, v := range published {
			bad[k] = v
		}
		for k, v := range change {
			bad[k] = v
		}
		if validRecipes([]any{bad}) {
			t.Fatalf("accepted invalid import %v", change)
		}
	}
	if validSavedFoods([]any{line}) {
		t.Fatal("unmatched line treated as food")
	}
}

func TestRecipesOnProfile(t *testing.T) {
	profile := healthFixture()
	item := obj{"name": "Migas", "portion": "1 cup", "servings": 2.0, "nutrients": obj{"protein": 14.0}}
	recipe := obj{"name": "Breakfast", "makes": 2.0, "items": []any{item}}
	profile["recipes"] = []any{recipe}
	if _, _, err := summary("profile", "me", profile); err != nil {
		t.Fatal(err)
	}
	if _, ok := profileCheckpoint(profile)["recipes"]; ok || profile["recipes"] == nil {
		t.Fatal("recipes belong on live profile only")
	}
	for _, bad := range []any{nil, []any{nil}, []any{obj{"name": "X", "makes": 0.0, "items": []any{item}}},
		[]any{obj{"name": "X", "makes": 1.0, "items": []any{}}}, []any{obj{"name": "X", "makes": 1.0, "items": []any{item}, "image": "raw"}},
	} {
		profile["recipes"] = bad
		if _, _, err := summary("profile", "me", profile); err == nil {
			t.Fatal("accepted invalid recipe")
		}
	}
	item["planned"] = true
	if validRecipes([]any{recipe}) {
		t.Fatal("saved a diary event as an ingredient")
	}
	delete(item, "planned")
	items := make([]any, 50)
	for i := range items {
		items[i] = item
	}
	recipe["items"] = items
	if validRecipes([]any{recipe, recipe, recipe, recipe, recipe, recipe, recipe}) {
		t.Fatal("unbounded ingredient count")
	}
}
