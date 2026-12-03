// התאמת טלפון בין פורמטים (05..., +972..., עם מקפים) — 9 הספרות האחרונות.
export function significantPhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-9)
}

/**
 * מספר בפורמט 972 בלי '+' ובלי מקפים (כמו wa_id של Meta), למשל 972501234567.
 * מקבל 050-123-4567, 0501234567, +972501234567, 972501234567 או 501234567. מספר לא ישראלי נשאר ספרות בלבד.
 */
export function toWhatsappPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('972')) return digits
  if (digits.startsWith('0')) return `972${digits.slice(1)}`
  if (digits.length === 9) return `972${digits}`
  return digits
}
