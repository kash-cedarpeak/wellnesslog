export function surface(width, height, scale) {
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

export async function ocrWorker() {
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
