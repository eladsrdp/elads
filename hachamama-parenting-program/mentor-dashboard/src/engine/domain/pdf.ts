// ולידציה משותפת להעלאת PDF (webhook של Make והעלאה ידנית מהדשבורד).
// SECURITY: בודקים תוכן (magic bytes) ולא סיומת/Content-Type שהלקוח שולח; שם המקור לא משמש בנתיב האחסון.

// Vercel מגביל גוף בקשה ל-4.5MB; PDF של שאלון קטן בהרבה.
export const MAX_PDF_BYTES = 4 * 1024 * 1024
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] // "%PDF-"

export function looksLikePdf(bytes: Uint8Array): boolean {
  return bytes.length >= PDF_MAGIC.length && PDF_MAGIC.every((b, i) => bytes[i] === b)
}

// שם המקור נשמר רק לתצוגה. מסירים נתיב ותווי בקרה.
export function cleanOriginalName(name: string): string | null {
  const base = name.split(/[\/]/).pop() ?? ''
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200)
  return cleaned || null
}
