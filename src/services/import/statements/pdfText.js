// Extrae el texto con su posición de un PDF, dentro del navegador: el archivo
// nunca sale del dispositivo. pdf.js pesa, así que solo se descarga al usarlo.
import { StatementError } from "./common.js";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 60;

async function loadPdfjs() {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

// Devuelve [{ width, items: [{ text, x, x2, y }] }] por página; `y` crece hacia abajo.
export async function extractPages(pdfjs, data) {
  const task = pdfjs.getDocument({ data, isEvalSupported: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    if (doc.numPages > MAX_PAGES) throw new StatementError("too_long", "El extracto tiene demasiadas páginas. Descarga uno con un rango de fechas más corto.");
    const pages = [];
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      pages.push({
        width,
        items: content.items
          .filter((item) => item.str && item.str.trim())
          .map((item) => ({ text: item.str.trim(), x: item.transform[4], x2: item.transform[4] + item.width, y: height - item.transform[5] })),
      });
    }
    return pages;
  } catch (error) {
    if (error instanceof StatementError) throw error;
    if (error?.name === "PasswordException") throw new StatementError("password", "El PDF está protegido con contraseña. Descárgalo sin contraseña desde la app de tu banco.", error);
    throw new StatementError("unreadable", "No pudimos leer el archivo. Comprueba que sea el PDF original de tu banco.", error);
  } finally {
    await task.destroy();
  }
}

export async function readPdfFile(file) {
  if (file.size > MAX_BYTES) throw new StatementError("too_big", "El archivo es demasiado grande (máximo 10 MB).");
  let pdfjs;
  try { pdfjs = await loadPdfjs(); } catch (error) {
    throw new StatementError("load_failed", "No pudimos cargar el lector de PDF. Revisa tu conexión y vuelve a intentarlo.", error);
  }
  return extractPages(pdfjs, new Uint8Array(await file.arrayBuffer()));
}
