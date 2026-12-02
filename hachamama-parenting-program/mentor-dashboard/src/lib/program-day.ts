// לוגיקת תאריכים טהורה — כפילות מכוונת וקטנה מ-server/src/domain/scheduling.ts
// (שתי אפליקציות עצמאיות ונפרסות בנפרד; לא הופך פונקציה של כמה שורות לחבילה משותפת — YAGNI).
import { DateTime } from 'luxon'

const ISRAEL_ZONE = 'Asia/Jerusalem'

const HEBREW_WEEKDAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

/** רגע (ISO) כתאריך DD/MM/YYYY לפי שעון ישראל. מחרוזת ריקה אם התאריך לא תקין. */
export function formatDateIL(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', { timeZone: ISRAEL_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)
}

/** התאריך המקומי באזור נתון (ברירת מחדל ישראל) של רגע נתון, כ-YYYY-MM-DD. */
export function getDateStringInZone(instant: Date, zone: string = ISRAEL_ZONE): string {
  return DateTime.fromJSDate(instant).setZone(zone).toISODate() as string
}

/** התאריך המקומי בישראל של רגע נתון, כ-YYYY-MM-DD. */
export function getIsraelDateString(instant: Date): string {
  return getDateStringInZone(instant, ISRAEL_ZONE)
}

/** באיזה "יום בתוכנית" (1-based) הנרשם נמצא, בהינתן day1_date שלו והתאריך הנוכחי. */
export function calculateProgramDayNumber(day1Date: string, todayDate: string): number {
  const d1 = DateTime.fromISO(day1Date, { zone: 'utc' })
  const today = DateTime.fromISO(todayDate, { zone: 'utc' })
  const diffDays = today.diff(d1, 'days').days
  return Math.round(diffDays) + 1
}

/**
 * יום 1 = יום ראשון הראשון שאחרי תאריך ההרשמה (לפי הזמן המקומי בישראל),
 * לעולם לא אותו יום ראשון עצמו — נרשם ביום ראשון מתחיל בראשון של השבוע הבא.
 */
export function calculateDay1Date(signupAt: Date, zone: string = ISRAEL_ZONE): string {
  const israelSignup = DateTime.fromJSDate(signupAt).setZone(zone)
  const dayOfWeek = israelSignup.weekday % 7 // luxon: 1=שני..7=ראשון → הופך ל-0=ראשון..6=שבת
  const daysUntilNextSunday = dayOfWeek === 0 ? 7 : 7 - dayOfWeek
  return israelSignup.plus({ days: daysUntilNextSunday }).toISODate() as string
}

/**
 * day1_date שגורם לנרשמת להיות ביום-תוכנית נתון *היום* (לפי השעון המקומי שלה).
 * משמש לעריכה ידנית של "היום בתוכנית" — בפועל מזיזים את day1_date, כי היום נגזר ממנו.
 */
export function day1DateForProgramDay(dayNumber: number, now: Date, zone: string = ISRAEL_ZONE): string {
  const today = DateTime.fromISO(getDateStringInZone(now, zone), { zone: 'utc' })
  return today.minus({ days: dayNumber - 1 }).toISODate() as string
}

/** שם היום בשבוע (בעברית) של התאריך המקומי הנוכחי באזור — באותו מינוח כמו calculateWeekdayName. */
export function localWeekdayName(now: Date, zone: string = ISRAEL_ZONE): string {
  const weekday = DateTime.fromJSDate(now).setZone(zone).weekday % 7 // 0=ראשון..6=שבת
  return HEBREW_WEEKDAY_NAMES[weekday]
}

/** באיזה שבוע בתוכנית (1-based) נמצא יום נתון — כל שבוע הוא 7 ימים, יום 1 הוא תמיד יום ראשון. */
export function calculateWeekNumber(dayNumber: number): number {
  return Math.ceil(dayNumber / 7)
}


/** שם היום בשבוע (בעברית) של יום נתון בתוכנית — יום 1 הוא תמיד יום ראשון, אז החזרה מחזורית כל 7. */
export function calculateWeekdayName(dayNumber: number): string {
  const offset = ((dayNumber - 1) % 7 + 7) % 7
  return HEBREW_WEEKDAY_NAMES[offset]
}

export interface DailyTriggerHistoryEntry {
  calendarDate: string
  clickedAt: string | null
}

/**
 * כמה ימים ברצף (מהיום אחורה) שהנרשם לא לחץ על כפתור הבוקר. `null` אם הנרשם לא
 * פעיל (paused/completed) — הרצף לא רלוונטי עבורו. "היום" נספר כ"לא לחץ" רק אם
 * כבר קיים לו daily_trigger להיום (אחרת ה-cron היומי עוד לא רץ, ומוקדם לתייג
 * "פספס"). העצירה קורית גם בפער (אין trigger לאותו תאריך) — סימן שהתוכנית עדיין
 * לא התחילה עבורו באותו תאריך, אין למה להמשיך אחורה.
 */
export function calculateMissedStreak(
  history: DailyTriggerHistoryEntry[],
  todayDate: string,
  participantStatus: string,
): number | null {
  if (participantStatus !== 'active') return null

  const clickedAtByDate = new Map(history.map((h) => [h.calendarDate, h.clickedAt]))
  let cursor = DateTime.fromISO(todayDate, { zone: 'utc' })
  if (!clickedAtByDate.has(cursor.toISODate() as string)) {
    cursor = cursor.minus({ days: 1 })
  }

  let streak = 0
  while (clickedAtByDate.has(cursor.toISODate() as string)) {
    if (clickedAtByDate.get(cursor.toISODate() as string) !== null) break
    streak++
    cursor = cursor.minus({ days: 1 })
  }
  return streak
}
