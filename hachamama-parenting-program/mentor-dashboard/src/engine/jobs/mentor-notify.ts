// התראות למנחה: (1) נרשמת מילאה שאלון, (2) 4 ימים רצופים בלי לחיצה על כפתור הבוקר.
// הקוד לא שולח מייל/וואטסאפ בעצמו — הוא שולח JSON עם kind="mentor_notification" ל-webhook הרגיל (MAKE_WEBHOOK_URL); ב-Make פילטר לפי kind מעביר למנחה.
// כל התראה נתבעת קודם ב-mentor_notifications (unique) כדי שלא תישלח פעמיים לאותו אירוע.
// SECURITY: ה-payload כולל שם נרשמת (נדרש כדי שההתראה תהיה שימושית) ופרטי קשר של המנחה, והולך רק ל-webhook
// שלנו ב-Make. שום דבר מזה לא נכתב ללוגים; הודעות שגיאה לא כוללות את ה-URL.
import { DateTime } from 'luxon'
import type { AppDB, MentorNotificationKind, ParticipantRow } from '../repository/interface'
import type { MentorNotifier } from '../make/client'
import { calculateProgramDayNumber, calculateWeekNumber, getDateStringInZone } from '../domain/scheduling'

/** מספר ימים רצופים בלי לחיצה שמפעיל התראה למנחה. */
export const INACTIVE_DAYS_THRESHOLD = 4
const MAX_STREAK_WALK_DAYS = 60

/**
 * שולח התראה למנחה המוצמדת לנרשמת (או mentor:null אם אין — ב-Make מנתבים ברירת מחדל).
 * מחזיר true רק אם נשלחה עכשיו; false אם כבר נשלחה בעבר לאותו אירוע, או אם הערוץ לא מוגדר.
 */
export async function notifyMentor(
  db: AppDB,
  notifier: MentorNotifier | null,
  input: { participant: ParticipantRow; event: MentorNotificationKind; refKey: string; now: Date; questionnaire?: { number: number; week: number } },
): Promise<boolean> {
  if (!notifier) return false
  const { participant, event, refKey, now, questionnaire } = input

  const claimed = await db.recordMentorNotification({ participantId: participant.id, kind: event, refKey })
  if (!claimed) return false

  try {
    const mentor = participant.assigned_mentor_id ? await db.getMentorContact(participant.assigned_mentor_id) : null
    const today = getDateStringInZone(now, participant.timezone)
    const dayNumber = calculateProgramDayNumber(participant.day1_date, today)
    await notifier.notify({
      event,
      participantName: participant.full_name,
      weekNumber: Math.max(0, calculateWeekNumber(dayNumber)),
      dayNumber,
      ...(questionnaire ? { questionnaireNumber: questionnaire.number, questionnaireWeek: questionnaire.week } : {}),
      mentor,
    })
    return true
  } catch (err) {
    // השליחה נכשלה — משחררים את התביעה כדי שניסיון הבא (ריצת cron הבאה) ישלח שוב.
    await db.releaseMentorNotification({ participantId: participant.id, kind: event, refKey }).catch(() => {})
    throw err
  }
}

/** רצף ימים בלי לחיצה (מהיום אחורה) + תאריך תחילת הרצף. "היום" נספר רק אם כבר קיים לו trigger. */
async function walkMissedStreak(
  db: AppDB,
  participantId: string,
  todayDate: string,
): Promise<{ streak: number; startDate: string | null }> {
  let cursor = DateTime.fromISO(todayDate, { zone: 'utc' })
  if (!(await db.findDailyTrigger(participantId, cursor.toISODate() as string))) {
    cursor = cursor.minus({ days: 1 })
  }
  let streak = 0
  let startDate: string | null = null
  while (streak < MAX_STREAK_WALK_DAYS) {
    const date = cursor.toISODate() as string
    const trigger = await db.findDailyTrigger(participantId, date)
    if (!trigger || trigger.clicked_at !== null) break
    streak++
    startDate = date
    cursor = cursor.minus({ days: 1 })
  }
  return { streak, startDate }
}

export interface InactivityAlertsResult {
  checked: number
  notified: number
  /** false כשהערוץ לא מוגדר — לא נבדק כלום. */
  enabled: boolean
  /** מספר נרשמות שהבדיקה/השליחה שלהן נכשלה (בלי פרטים מזהים). */
  errors: number
}

export async function runInactivityAlerts(db: AppDB, notifier: MentorNotifier | null, now: Date): Promise<InactivityAlertsResult> {
  if (!notifier) return { checked: 0, notified: 0, enabled: false, errors: 0 }

  const participants = await db.getActiveParticipants()
  let notified = 0
  let errors = 0
  for (const participant of participants) {
    try {
      const today = getDateStringInZone(now, participant.timezone)
      if (calculateProgramDayNumber(participant.day1_date, today) < 1) continue // התוכנית עוד לא התחילה
      const { streak, startDate } = await walkMissedStreak(db, participant.id, today)
      if (streak < INACTIVE_DAYS_THRESHOLD || !startDate) continue
      // ref_key = תחילת הרצף: יציב כל עוד לא הייתה לחיצה, ולכן אותו רצף מתריע פעם אחת בלבד.
      if (await notifyMentor(db, notifier, { participant, event: 'inactive_4_days', refKey: startDate, now })) notified++
    } catch {
      errors++ // SECURITY: בלי פרטי נרשמת/שגיאה גולמית.
    }
  }
  return { checked: participants.length, notified, enabled: true, errors }
}
