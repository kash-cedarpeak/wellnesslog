import { parseLabPage } from "./labReport.js";

const maxPages = 12,
  maxBytes = 20 * 1024 * 1024;
const supported = /\.(?:pdf|png|jpe?g|webp)$/i;

function surface(width, height, scale) {
  const canvas = document.createElement("canvas");
  const factor = Math.min(
    scale,
    Math.sqrt(5000000 / (width * height)),
    4000 / Math.max(width, height),
  );
  canvas.width = Math.floor(width * factor);
  canvas.height = Math.floor(height * factor);
  const context = canvas.getContext("2d", { alpha: false });
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context, factor };
}

function pdfWords(items, viewport) {
  const words = [];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const [left, base] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    );
    const h = item.height * viewport.scale;
    for (const match of item.str.matchAll(/\S+/g)) {
      const x =
        left +
        (item.width * viewport.scale * (match.index + match[0].length / 2)) /
          item.str.length;
      words.push({ text: match[0], x, y: base - h / 2, h });
    }
  }
  return words;
}

async function ocrWorker() {
  const [{ createWorker }, worker, core, model] = await Promise.all([
    import("tesseract.js"),
    import("tesseract.js/dist/worker.min.js?url"),
    import("tesseract.js-core/tesseract-core-lstm.wasm.js?url"),
    import("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url"),
  ]);
  // Same-origin assets only. Never use Tesseract's CDN defaults.
  const langPath = new URL(".", new URL(model.default, location.href)).href;
  return new Promise((resolve, reject) => {
    createWorker("eng", 1, {
      workerPath: worker.default,
      corePath: core.default,
      langPath,
      workerBlobURL: false,
      cacheMethod: "none",
      errorHandler: reject,
    }).then(resolve, reject);
  });
}

async function ocrWords(worker, canvas) {
  // Single block keeps columns on one line. Coordinates preserve empty cells.
  const { data } = await worker.recognize(
    canvas,
    { tessedit_pageseg_mode: "6" },
    { tsv: true, text: false },
  );
  return data.tsv.split("\n").flatMap((line) => {
    const cols = line.split("\t");
    if (cols[0] !== "5" || !cols[11]?.trim()) return [];
    const [x, y, w, h] = cols.slice(6, 10).map(Number);
    return [{ text: cols[11].trim(), x: x + w / 2, y: y + h / 2, h }];
  });
}

async function pdfPages(file, remaining, process, signal) {
  const [pdf, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = pdf.getDocument({
    data: bytes,
    isEvalSupported: false,
    useWasm: false,
    maxImageSize: 25000000,
    verbosity: 0,
  });
  const abort = () => task.destroy().catch(() => {});
  signal.addEventListener("abort", abort, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > remaining)
      throw new ReportError(
        "Choose up to 12 pages in total. Split larger PDFs before uploading.",
      );
    for (let n = 1; n <= doc.numPages; n++) {
      signal.throwIfAborted();
      const page = await doc.getPage(n);
      const view = page.getViewport({ scale: 1 });
      const { canvas, context, factor } = surface(view.width, view.height, 2.5);
      const viewport = page.getViewport({ scale: factor });
      const text = await page.getTextContent();
      await page.render({ canvasContext: context, viewport }).promise;
      await process(canvas, pdfWords(text.items, viewport), n, doc.numPages);
      page.cleanup();
    }
  } finally {
    signal.removeEventListener("abort", abort);
    await task.destroy();
  }
}

class ReportError extends Error {}

// Files, source images and recognition output live only in this import session.
export async function readLabReport(files, signal, progress) {
  if (files.some((file) => !supported.test(file.name)))
    throw Error("Choose a PDF, PNG, JPEG or WebP file.");
  if (
    files.length > maxPages ||
    files.reduce((sum, file) => sum + file.size, 0) > maxBytes
  )
    throw Error("Choose up to 12 pages and 20 MiB in total.");
  let worker;
  const pages = [];
  const abort = () => worker?.terminate();
  signal.addEventListener("abort", abort, { once: true });
  try {
    for (const file of files) {
      signal.throwIfAborted();
      progress("Opening " + file.name);
      const start = pages.length;
      if (start >= maxPages)
        throw new ReportError("Choose up to 12 pages in total.");
      async function process(canvas, words, page, total) {
        signal.throwIfAborted();
        const label =
          file.name + (total > 1 ? " · Page " + page + " of " + total : "");
        let parsed = parseLabPage(words);
        const scanned = !parsed.rows.length;
        let failed = false;
        if (scanned) {
          progress("Reading image text · " + label);
          try {
            worker ??= await ocrWorker();
            signal.throwIfAborted();
            const ocr = parseLabPage(await ocrWords(worker, canvas));
            if (ocr.dates.length) parsed.dates.push(...ocr.dates);
            parsed.rows = ocr.rows;
          } catch {
            failed = true;
          }
        }
        signal.throwIfAborted();
        const image = canvas.toDataURL("image/jpeg", 0.89);
        canvas.width = canvas.height = 0;
        pages.push({ label, image, scanned, failed, ...parsed });
      }
      if (/\.pdf$/i.test(file.name))
        await pdfPages(file, maxPages - start, process, signal);
      else {
        if (!/^image\/(png|jpeg|webp)$/.test(file.type) && file.type)
          throw new ReportError("Choose a PNG, JPEG or WebP screenshot.");
        const bitmap = await createImageBitmap(file);
        const { canvas, context } = surface(
          bitmap.width,
          bitmap.height,
          Math.max(1, Math.min(3, 1900 / bitmap.width)),
        );
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        await process(canvas, [], 1, 1);
      }
      const report = pages.slice(start);
      const dates = [...new Set(report.flatMap((p) => p.dates))];
      for (const p of report) {
        const local = [...new Set(p.dates)];
        p.date =
          local.length === 1 ? local[0] : dates.length === 1 ? dates[0] : "";
        for (const row of p.rows) row.date ||= p.date;
      }
    }
    if (pages.reduce((n, p) => n + p.rows.length, 0) > 500)
      throw new ReportError(
        "More than 500 readings detected. Choose fewer pages at once.",
      );
    return pages;
  } catch (e) {
    if (e instanceof ReportError) throw e;
    if (e.name === "PasswordException")
      throw Error("This PDF is locked. Try screenshots of the results pages.");
    throw Error(
      "Could not read this file. Try a clear screenshot or an unlocked PDF.",
    );
  } finally {
    signal.removeEventListener("abort", abort);
    await worker?.terminate();
  }
}
