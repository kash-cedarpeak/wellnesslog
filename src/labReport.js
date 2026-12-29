import { checkHealth, resultDate, seriesKey } from "./health.js";

// Both PDF text and OCR supply positioned words. Join by baseline, not by the
// order a PDF producer wrote a column or an OCR engine traversed the page.
function linesOf(words) {
  const lines = [];
  for (const word of words.sort((a, b) => a.y - b.y)) {
    const line = lines.at(-1);
    if (line && Math.abs(word.y - line.y) <= Math.max(word.h, line.h) * 0.48)
      line.words.push(word);
    else lines.push({ y: word.y, h: word.h, words: [word] });
  }
  return lines.map((l) => l.words.sort((a, b) => a.x - b.x));
}

const pad = (n) => String(n).padStart(2, "0");
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function asDate(text) {
  const written = text.match(/^([a-z]+) (\d\d?),? (\d{4})$/i);
  if (written)
    text = [
      written[3],
      pad(months.indexOf(written[1].slice(0, 3).toLowerCase()) + 1),
      pad(written[2]),
    ].join("-");
  const us = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  const ym = text.match(
    /^((?:19|20)\d{2})[-/]([a-z]{3,4}|\d{1,2})(?:[-/](\d{1,2}))?$/i,
  );
  let date = text;
  if (us) {
    const year = us[3].length === 2 ? "20" + us[3] : us[3];
    date = [year, pad(us[1]), pad(us[2])].join("-");
  } else if (ym) {
    const month =
      Number(ym[2]) || months.indexOf(ym[2].slice(0, 3).toLowerCase()) + 1;
    date = ym[1] + "-" + pad(month) + (ym[3] ? "-" + pad(ym[3]) : "");
  }
  return /^(19|20)\d\d/.test(date) && resultDate(date) ? date : "";
}

const join = (words) =>
  words
    .map((w) => w.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
const number = /^(?:[<>]=?|[≤≥])?-?\d+(?:\.\d+)?$/;
const unit =
  /^(?:%|ratio|[a-zµμ]+(?:\d)?\/[a-zµμ\d.^/]+|[x×]?10(?:\^|e|\*\*)?\d\/[µμa-z]+|mmhg|fl|pg|sec|seconds?|iu|u|mg|ng|mmol)$/i;
const metadata =
  /^(?:age|sex|gender|dob|date|birth|phone|fax|address|id|patient|provider|doctor|physician|account|specimen|sample|accession|collected|collection|received|reported|report|result|reference|range|normal|page|order|printed|lab(?:oratory)? (?:id|number)|total pages|version|copyright|confidential|fasting(?! glucose)|time|flag|test name|units?)\b/i;
const cleanName = (text) => text.replace(/^[|:*\s]+|[\s:*|.]+$/g, "").trim();
const candidateName = (s) =>
  /[a-z][a-z0-9]/i.test(s) &&
  s.length <= 80 &&
  !metadata.test(s) &&
  !/@|https?:|\d{5,}/i.test(s);

// A missing measurement remains missing. In a history grid, align values
// with dated column centres so a blank cannot shift the remaining readings.
function gridReadings(words, columns) {
  const gap = Math.min(...columns.slice(1).map((c, i) => c.x - columns[i].x));
  const boundary = columns[0].x - gap * 0.55;
  const name = cleanName(join(words.filter((w) => w.x < boundary)));
  if (!candidateName(name)) return [];
  const cells = new Map();
  for (const w of words.filter((w) => w.x >= boundary)) {
    const nearest = columns.reduce((a, b) =>
      Math.abs(a.x - w.x) < Math.abs(b.x - w.x) ? a : b,
    );
    if (Math.abs(nearest.x - w.x) > gap * 0.49) continue;
    const value = w.text.replace(/%$/, "");
    if (!number.test(value)) continue;
    const row = {
      name,
      date: nearest.date,
      value,
      unit: w.text.endsWith("%") ? "%" : "",
    };
    cells.set(nearest, cells.has(nearest) ? null : row);
  }
  return [...cells.values()].filter(Boolean);
}

function singleReading(text) {
  // Keep the first measured value. Do not turn a reference interval,
  // a previous result, a page number or a printed date into a result.
  const line = text
    .replace(/[|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /\s+(?:ref(?:erence)? (?:interval|range)|normal range|previous result)\b.*/i,
      "",
    )
    .replace(/([<>]=?|[≤≥])\s+(?=\d)/g, "$1")
    .replace(/(\d)\s*([HL])\b/g, "$1 $2")
    .replace(/(\d)(%|[a-zµμ]+\/[a-zµμ]+)/gi, "$1 $2");
  if (!line || metadata.test(line) || line.length > 500) return;
  const tokens = line.split(" ");
  for (let i = 1; i < tokens.length; i++) {
    const value = tokens[i].replace(/\*+$/, "");
    if (!number.test(value)) continue;
    const name = cleanName(tokens.slice(0, i).join(" "));
    if (!candidateName(name)) return;
    if (
      /^(?:-|–|—|to)$/i.test(tokens[i + 1] || "") ||
      /(?:[–—-]|\bto)$/.test(name)
    )
      return;
    const rest = tokens.slice(i + 1);
    // Vitamin D 25 and similar multi-word names can contain numbers.
    if (
      rest.length &&
      !unit.test(rest[0]) &&
      !/^(?:H|L|high|low|abnormal|\*|[<>≤≥\d-])/i.test(rest[0])
    )
      continue;
    if (/^\d{4}$/.test(value) && asDate(value) && !rest.length) return;
    const u = rest.find((t) => unit.test(t)) || "";
    if (
      number.test(rest[0]) &&
      !/^[-–—]$/.test(rest[1]) &&
      !rest.some((t) => /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(t))
    )
      return;
    return { name, value, unit: u, date: "" };
  }
}

export function parseLabPage(words) {
  const dates = new Set(),
    rows = [];
  let columns = [];
  for (const line of linesOf(words)) {
    const text = join(line);
    const collected = text.match(
      /\b(?:date (?:of )?collected|collected(?: on)?|(?:specimen |sample )?collection(?: date)?|date of collection|drawn|test date|date of service)\s*(?:\/\s*time)?\s*[:#-]?\s*(\d{1,4}[/-]\d{1,2}[/-]\d{2,4}|[a-z]+ \d\d?,? \d{4})\b/i,
    );
    if (collected) {
      const date = asDate(collected[1]);
      if (date) dates.add(date);
      continue;
    }
    const headers = line
      .map((w) => ({ x: w.x, date: asDate(w.text) }))
      .filter((c) => c.date);
    if (
      headers.length &&
      headers.length >= line.length - 1 &&
      (headers.length > 1 ||
        headers.length === line.length ||
        /^(?:date|test|name)\b/i.test(text)) &&
      !/dob|birth|report|printed|received/i.test(text)
    ) {
      columns = headers;
      continue;
    }
    if (columns.length > 1) rows.push(...gridReadings(line, columns));
    else {
      const row = singleReading(text);
      if (row) rows.push({ ...row, date: columns[0]?.date || "" });
    }
  }
  return { dates: [...dates], rows };
}

export function reviewRows(rows, saved) {
  const key = (r) => JSON.stringify([seriesKey(r), r.date]);
  const existing = new Map(saved.map((r) => [key(r), r]));
  const seen = new Set();
  return rows.map((draft) => {
    const row = Object.fromEntries(
      ["name", "date", "value", "unit"].map((k) => [k, draft[k].trim()]),
    );
    let issue = "";
    try {
      checkHealth({ labs: [row] });
      const id = key(row),
        prior = existing.get(id);
      if (prior)
        issue =
          prior.value === row.value
            ? "Already saved"
            : "Existing result is " +
              prior.value +
              ". Edit it in Lab history to replace it.";
      else if (seen.has(id)) issue = "Repeated test and date in this upload.";
      if (draft.include) seen.add(id);
    } catch (e) {
      issue = e.message;
    }
    return { row, issue };
  });
}
