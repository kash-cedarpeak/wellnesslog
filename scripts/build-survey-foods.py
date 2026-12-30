"""python3 scripts/build-survey-foods.py FoodData_Central_survey_food_csv_2024-10-31.zip > src/surveyFoods.json"""
import csv
import io
import json
import sys
import zipfile

# Public domain USDA FNDDS 2021-2023. In this release food_nutrient.nutrient_id
# uses USDA nutrient numbers, not the FDC ids in the SR Legacy export.
keys = {
    208: "calories", 203: "protein", 205: "carbs", 204: "fat", 291: "fiber",
    301: "calcium", 304: "magnesium", 309: "zinc", 303: "iron", 306: "potassium",
    320: "vitaminA", 401: "vitaminC", 328: "vitaminD", 323: "vitaminE", 430: "vitaminK",
    404: "thiamin", 405: "riboflavin", 415: "vitaminB6", 435: "folate",
    418: "vitaminB12", 421: "choline", 312: "copper", 305: "phosphorus", 317: "selenium",
}
# Omit niacin because the survey reports mg, without the tryptophan to compute NE.
with zipfile.ZipFile(sys.argv[1]) as archive:
    def rows(name):
        path, = [p for p in archive.namelist() if p.endswith("/" + name + ".csv")]
        with archive.open(path) as file:
            yield from csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig"))

    foods = {r["fdc_id"]: [int(r["fdc_id"]), r["description"], [], {}] for r in rows("food")}
    for r in rows("food_nutrient"):
        key = keys.get(int(r["nutrient_id"]))
        if key and float(r["amount"]) > 0:
            foods[r["fdc_id"]][3][key] = float(r["amount"])
    for r in sorted(rows("food_portion"), key=lambda r: int(r["seq_num"])):
        label, grams = r["portion_description"], float(r["gram_weight"])
        size = [label, grams]
        choices = foods[r["fdc_id"]][2]
        if 0 < grams and label and len(label) < 95 and not label.startswith("Guideline") and size not in choices:
            choices.append(size)
    # A compact positional representation keeps this lazy chunk small.
    def encode(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    print('{"keys":' + encode(list(keys.values())) + ',"rows":[')
    lines = []
    for fid, name, choices, values in foods.values():
        if not values:
            continue
        lines.append(encode([fid, name, choices, [values.get(k, 0) for k in keys.values()]]))
    print(",\n".join(lines))
    print("]}")
