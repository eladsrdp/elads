// התאמת טלפון בין פורמטים (05..., +972..., עם מקפים) — 9 הספרות האחרונות.
export function significantPhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-9)
}
