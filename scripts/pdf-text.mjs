/**
 * Reads positioned text from a PDF with the bundled pdf.js. Everything stays on
 * the Foundry host: the PDF bytes, the worker and the font data are local.
 */
const vendorURL = new URL("../vendor/pdfjs/", import.meta.url);
const url = path => new URL(path, vendorURL).href;

let pdfjsPromise = null;
async function loadPdfJs() {
  pdfjsPromise ??= import(url("pdf.mjs")).then(pdfjs => {
    pdfjs.GlobalWorkerOptions.workerSrc = url("pdf.worker.mjs");
    return pdfjs;
  });
  return pdfjsPromise;
}

/** Parses "1-5, 8, 10-" into page numbers within 1..max. */
export function pageRange(spec, max) {
  const text = String(spec ?? "").trim();
  if (!text) return Array.from({ length: max }, (_, i) => i + 1);
  const pages = new Set();
  for (const part of text.split(",")) {
    const m = part.trim().match(/^(\d+)?\s*(?:-\s*(\d+)?)?$/);
    if (!m || (!m[1] && !m[2])) continue;
    const isRange = part.includes("-");
    const a = m[1] ? parseInt(m[1]) : 1;
    const b = isRange ? (m[2] ? parseInt(m[2]) : max) : a;
    for (let p = Math.max(1, a); p <= Math.min(max, b); p++) pages.add(p);
  }
  return [...pages].sort((x, y) => x - y);
}

/** Cleans a PDF title or file name into a book name. */
export function bookNameFrom(title, fileName) {
  const clean = s => String(s ?? "")
    .replace(/\.pdf$/i, "")
    .replace(/^(Exalted\s*(3e|3rd\s*(Edition|Ed\.?)|Third\s*Edition)?|Ex3|EX3)\s*[-–—:_]\s*/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const t = clean(title);
  if (t && !/^(untitled|microsoft word|document\d*)/i.test(t)) return t;
  return clean(fileName);
}

/**
 * @param {ArrayBuffer|Uint8Array} bytes
 * @returns {Promise<{ pages: object[], title: string, numPages: number }>}
 */
export async function readPdf(bytes, { pages: spec = "", onProgress = () => {} } = {}) {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({
    data: bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes),
    isEvalSupported: false,
    cMapUrl: url("cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: url("standard_fonts/"),
    wasmUrl: url("wasm/")
  });
  const pdf = await task.promise;
  try {
    let title = "";
    try { title = (await pdf.getMetadata())?.info?.Title ?? ""; } catch (err) { /* no metadata */ }
    const selected = pageRange(spec, pdf.numPages);
    const pages = [];
    for (const [index, n] of selected.entries()) {
      onProgress(index + 1, selected.length, n);
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      pages.push({
        page: n,
        width: viewport.width,
        height: viewport.height,
        items: content.items.filter(i => typeof i.str === "string").map(i => ({
          str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: i.height, font: i.fontName
        }))
      });
      page.cleanup?.();
    }
    return { pages, title, numPages: pdf.numPages };
  } finally {
    // pdf.js 6 removed PDFDocumentProxy.destroy(); the loading task owns the document.
    if (typeof pdf.destroy === "function") await pdf.destroy();
    else await task.destroy();
  }
}
