package main

import (
	"net/url"
	"strings"
	"unicode/utf8"
)

// A coverage profile stores label quantities and user overrides. It never
// creates regimen entries, scheduled doses or intake events.
func validNutrition(raw any) bool {
	profile, ok := raw.(obj)
	if !ok {
		return false
	}
	// Accept legacy drafts with manual targets on import.
	legacy, hasTargets := profile["targets"]
	if (hasTargets && (len(profile) != 2 || !validAmounts(legacy))) || (!hasTargets && len(profile) != 1) {
		return false
	}
	labels, ok := profile["labels"].([]any)
	if !ok || len(labels) > 500 {
		return false
	}
	seen := make(map[string]bool, len(labels))
	for _, item := range labels {
		label, ok := item.(obj)
		name := str(label["name"])
		if !ok || name == "" || seen[name] || !healthText(name, 120) ||
			!healthText(label["product"], 120) || !validQuantity(label["units"]) || !validQuantity(label["daily"]) ||
			!validAmounts(label["nutrients"]) || !validSupplementDetails(label) {
			return false
		}
		seen[name] = true
	}
	return true
}

// Old snapshots have five fields and only report nutrients. New labels also
// capture the serving unit and ingredients that have no Daily Value.
func validSupplementDetails(label obj) bool {
	nutrients := len(label["nutrients"].(obj))
	if len(label) == 5 {
		return nutrients > 0
	}
	ingredients, ok := label["ingredients"].([]any)
	if len(label) != 7 || !ok || !healthText(label["unit"], 32) || str(label["unit"]) == "" ||
		len(ingredients) > 20 || len(ingredients)+nutrients == 0 {
		return false
	}
	for _, raw := range ingredients {
		item, ok := raw.(obj)
		if !ok || len(item) != 3 || !healthText(item["name"], 120) || str(item["name"]) == "" ||
			!validQuantity(item["amount"]) {
			return false
		}
		switch str(item["unit"]) {
		case "g", "mg", "mcg", "IU", "FU":
		default:
			return false
		}
	}
	return true
}

func validQuantity(raw any) bool {
	n := num(raw)
	return n >= 0.0001 && n <= 1000000
}

func validAmounts(raw any) bool {
	amounts, ok := raw.(obj)
	if !ok {
		return false
	}
	for key, amount := range amounts {
		switch key {
		case "carbs", "fat", "calories", "protein", "calcium", "magnesium", "zinc", "vitaminD", "vitaminC", "vitaminB12",
			"iron", "fiber", "potassium", "vitaminA", "vitaminE", "vitaminK", "thiamin",
			"riboflavin", "niacin", "pantothenic", "vitaminB6", "biotin", "folate",
			"selenium", "copper", "phosphorus", "iodine", "manganese", "chromium", "molybdenum", "choline":
			if !validQuantity(amount) {
				return false
			}
		default:
			return false
		}
	}
	return true
}

// One versioned record per date. Persist label snapshots so future catalog
// changes cannot silently change the nutrients logged on an earlier date.
func validFoodLog(log obj) bool {
	return len(log) == 3 && len(str(log["date"])) == 10 && str(log["date"])[0] != '0' && validSavedFoods(log["items"])
}

// Cookbook metadata belongs only to the recipe, never a food-log snapshot.
func validRecipeDetails(recipe obj) bool {
	if raw, ok := recipe["sourceUrl"]; ok {
		s := str(raw)
		u, err := url.Parse(s)
		if err != nil || !validRecipeURL(u) || !strings.HasPrefix(s, "https://") ||
			strings.ContainsAny(s, " \\#") || len(s) > 2048 || !healthText(raw, 2048) {
			return false
		}
	}
	if notes, ok := recipe["notes"]; ok && (str(notes) == "" || !healthText(notes, 1500)) {
		return false
	}
	if raw, ok := recipe["steps"]; ok {
		steps, ok := raw.([]any)
		if !ok || len(steps) == 0 || len(steps) > 60 {
			return false
		}
		total := 0
		for _, step := range steps {
			total += utf8.RuneCountInString(str(step))
			if total > 12000 || str(step) == "" || !healthText(step, 2000) {
				return false
			}
		}
	}
	return true
}

func validRecipes(raw any) bool {
	list, ok := raw.([]any)
	if !ok || len(list) > 50 {
		return false
	}
	count := 0
	for _, v := range list {
		r, ok := v.(obj)
		items, isList := r["items"].([]any)
		review, imported := r["review"]
		nutrients, published := r["perServing"]
		fields := 3
		for _, key := range []string{"sourceUrl", "steps", "notes"} {
			if _, exists := r[key]; exists {
				fields++
			}
		}
		if imported {
			if !isList || len(items) != 0 {
				return false
			}
			items, isList = review.([]any)
			fields++
		}
		if published {
			facts, ok := nutrients.(obj)
			if !imported || !ok || !validAmounts(facts) || !validQuantity(facts["calories"]) {
				return false
			}
			fields++
		}
		count += len(items)
		if !ok || len(r) != fields || !validRecipeDetails(r) || str(r["name"]) == "" || !healthText(r["name"], 120) ||
			!validQuantity(r["makes"]) || num(r["makes"]) < 1 || num(r["makes"]) > 1000 ||
			!isList || len(items) == 0 || len(items) > 50 || count > 300 {
			return false
		}
		pending := false
		for _, raw := range items {
			item, _ := raw.(obj)
			if line, exists := item["line"]; imported && exists {
				if len(item) != 1 || str(line) == "" || !healthText(line, 500) {
					return false
				}
				pending = true
				continue
			}
			_, meal := item["meal"]
			_, planned := item["planned"]
			if published || meal || planned || !validSavedFoods([]any{raw}) {
				return false
			}
		}
		if imported && !pending {
			return false
		}
	}
	return true
}

// The normalized serving count remains authoritative. Optional measurement
// metadata restores the unit and the food-specific conversion when editing.
func validFoodMeasure(raw any) bool {
	m, ok := raw.(obj)
	if !ok {
		return false
	}
	switch str(m["unit"]) {
	case "serving", "g", "kg", "mg", "oz", "tsp", "tbsp", "cup", "fl oz", "mL", "L":
	default:
		return false
	}
	if grams, given := m["gramsPerTsp"]; given {
		return len(m) == 2 && num(grams) > 0 && num(grams) <= 1000000
	}
	return len(m) == 1
}

func validSavedFoods(raw any) bool {
	items, ok := raw.([]any)
	if !ok || len(items) > 100 {
		return false
	}
	for _, raw := range items {
		item, ok := raw.(obj)
		nutrients, nutrientsOK := item["nutrients"].(obj)
		if !ok || str(item["name"]) == "" || !healthText(item["name"], 120) ||
			str(item["portion"]) == "" || !healthText(item["portion"], 120) ||
			!validQuantity(item["servings"]) || num(item["servings"]) > 1000 ||
			!nutrientsOK || len(nutrients) == 0 || !validAmounts(nutrients) {
			return false
		}
		for key, v := range item {
			switch key {
			case "name", "portion", "servings", "nutrients":
			case "planned":
				if _, ok := v.(bool); !ok {
					return false
				}
			case "meal":
				switch str(v) {
				case "Breakfast", "Lunch", "Dinner", "Snacks":
				default:
					return false
				}
			case "measure":
				if !validFoodMeasure(v) {
					return false
				}
			case "menuFacts":
				if !validMenuFacts(v) {
					return false
				}
			case "restaurant":
				if str(v) == "" || !healthText(v, 120) {
					return false
				}
			case "origin":
				if !healthText(v, 120) {
					return false
				}
			case "barcode":
				code := str(v)
				if len(code) != 8 && (len(code) < 12 || len(code) > 14) {
					return false
				}
				for _, c := range code {
					if c < '0' || c > '9' {
						return false
					}
				}
			default:
				return false
			}
		}
	}
	return true
}
