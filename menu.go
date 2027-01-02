package main

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
)

// A menu import is an unsaved, editable serving. Never return markup, arbitrary
// product metadata or the URL (which may include private query parameters).
type menuServing struct {
	Name       string             `json:"name"`
	Restaurant string             `json:"restaurant"`
	Portion    string             `json:"portion"`
	Nutrients  map[string]float64 `json:"nutrients"`
	MenuFacts  map[string]float64 `json:"menuFacts,omitempty"`
}

var menuFields = []struct {
	field, key, unit string
	extra            bool
}{
	{"calories", "calories", "kcal", false},
	{"proteinContent", "protein", "g", false},
	{"carbohydrateContent", "carbs", "g", false},
	{"fatContent", "fat", "g", false},
	{"fiberContent", "fiber", "g", false},
	{"sodiumContent", "sodium", "mg", true},
	{"cholesterolContent", "cholesterol", "mg", true},
	{"saturatedFatContent", "saturatedFat", "g", true},
	{"transFatContent", "transFat", "g", true},
	{"sugarContent", "sugar", "g", true},
}

var menuAmount = regexp.MustCompile(`^([0-9]+(?:\.[0-9]+)?)\s*(kcal|cal|calories|mg|g)$`)

func menuText(v any) string {
	s := strings.Join(strings.Fields(str(v)), " ")
	if !healthText(s, 120) || strings.ContainsAny(s, "<>\x00") {
		return ""
	}
	return s
}

func menuValues(v any) []any {
	if list, ok := v.([]any); ok {
		return list
	}
	if v == nil {
		return nil
	}
	return []any{v}
}

func menuDocument(body []byte) *[]menuServing {
	// Index by document-local ID only. References never trigger another fetch.
	var products []obj
	byID := make(map[string]obj)
	restaurants := make(map[string]bool)
	var collect func(any, int)
	collect = func(raw any, depth int) {
		if depth > 10 {
			return
		}
		for _, value := range menuValues(raw) {
			node, ok := value.(obj)
			if !ok {
				continue
			}
			if id := str(node["@id"]); id != "" && len(node) > 1 {
				byID[id] = node
			}
			t := node["@type"]
			if schemaType(t, "Restaurant") || schemaType(t, "FoodEstablishment") || schemaType(t, "FastFoodRestaurant") {
				if name := menuText(node["name"]); name != "" {
					restaurants[name] = true
				}
			}
			if (schemaType(t, "MenuItem") || schemaType(t, "Product")) && node["nutrition"] != nil {
				products = append(products, node)
			}
			for _, key := range []string{"@graph", "mainEntity", "hasMenu", "hasMenuSection", "hasMenuItem", "hasVariant", "itemListElement", "item"} {
				if child, ok := node[key]; ok {
					collect(child, depth+1)
				}
			}
		}
	}
	visitLinkedData(body, func(data []byte) bool {
		var root any
		if json.Unmarshal(data, &root) == nil {
			collect(root, 0)
		}
		return false
	})
	resolve := func(value any) obj {
		node, _ := value.(obj)
		if len(node) == 1 && str(node["@id"]) != "" {
			return byID[str(node["@id"])]
		}
		return node
	}
	var restaurant string
	if len(restaurants) == 1 {
		for name := range restaurants {
			restaurant = name
		}
	}
	var choices []menuServing
	for _, item := range products {
		brand := restaurant
		if brand == "" {
			brand = menuText(resolve(item["brand"])["name"])
			if brand == "" {
				brand = menuText(item["brand"])
			}
		}
		for _, raw := range menuValues(item["nutrition"]) {
			n := resolve(raw)
			if n == nil {
				continue
			}
			food := menuServing{Name: menuText(item["name"]), Restaurant: brand, Portion: menuText(n["servingSize"]), Nutrients: map[string]float64{}, MenuFacts: map[string]float64{}}
			for _, field := range menuFields {
				match := menuAmount.FindStringSubmatch(strings.ToLower(menuText(n[field.field])))
				if match == nil {
					continue
				}
				unit := match[2]
				if unit == "cal" || unit == "calories" {
					unit = "kcal"
				}
				if unit != field.unit {
					continue
				}
				v, err := strconv.ParseFloat(match[1], 64)
				if err != nil || v > 1000000 || (v != 0 && v < 0.0001) {
					continue
				}
				if field.extra {
					food.MenuFacts[field.key] = v
				} else {
					food.Nutrients[field.key] = v
				}
			}
			if len(food.Nutrients) > 0 {
				choices = append(choices, food)
				if len(choices) > 100 {
					return nil
				}
			}
		}
	}
	if len(choices) == 0 {
		return nil
	}
	return &choices
}

func validMenuFacts(raw any) bool {
	facts, ok := raw.(obj)
	if !ok || len(facts) == 0 {
		return false
	}
	for key, value := range facts {
		known := false
		for _, field := range menuFields {
			if field.extra && field.key == key {
				known = true
				break
			}
		}
		if !known || (value != 0.0 && !validQuantity(value)) {
			return false
		}
	}
	return true
}
