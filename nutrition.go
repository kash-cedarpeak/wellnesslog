package main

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
		if !ok || len(label) != 5 || name == "" || seen[name] || !healthText(name, 120) ||
			!healthText(label["product"], 120) || !validQuantity(label["units"]) || !validQuantity(label["daily"]) ||
			!validAmounts(label["nutrients"]) || len(label["nutrients"].(obj)) == 0 {
			return false
		}
		seen[name] = true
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
