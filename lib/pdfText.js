// Extract text from an uploaded PDF. Uses unpdf (current pdf.js, serverless-
// friendly). Replaces pdf-parse, whose bundled 2018 pdf.js rejected about half
// of a set of valid test PDFs with "bad XRef entry".
import { extractText, getDocumentProxy } from 'unpdf';

export async function pdfToText(buffer) {
  const doc = await getDocumentProxy(new Uint8Array(buffer));
  try {
    const { text } = await extractText(doc, { mergePages: true });
    return Array.isArray(text) ? text.join('\n') : String(text || '');
  } finally {
    await doc.destroy?.();
  }
}
