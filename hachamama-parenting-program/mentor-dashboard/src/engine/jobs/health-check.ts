// בדיקת בריאות — מזהה נרשמות שהיו אמורות לקבל הודעה היום ולא קיבלו, *לפני* שמישהו מתלונן.
// נולד מתקלת 2026-11-08 (שבוע 11): הודעות לא נשלחו למספר משפחות בלי שום סימן במערכת.
// לא שולחת כלום לנרשמות — רק קוראת ומדווחת.
// SECURITY: הדוח לא כולל שם/טלפון (PII) — רק קידומת מזהה + מספר יום + סוג תקלה.
import type { AppDB } from '../repository/interface'
import { calculateProgramDayNumber, combineDateAndTimeInZone, getDateStringInZone } from '../domain/scheduling'
import { sendTimeFor } from './send-triggers'

export type HealthIssueKind =
  | 'no_content' // אין הודעות ליום-התוכן של הנרשמת (בגרסה שלה) — generate-daily מדלג בשקט
  | 'no_trigger' // יש תוכן, אבל לא נוצר daily_trigger
  | 'trigger_not_sent' // trigger קיים, לא נשלח אחרי שעת השליחה
  | 'no_deliveries_after_click' // לחצה, אבל אין אף message_delivery
  | 'check_error' // הבדיקה עצמה נכשלה עבור הנרשמת

export interface HealthIssue {
  kind: HealthIssueKind
  participantRef: string
  dayNumber: number
}

export interface HealthCheckResult {
  checked: number
  issues: HealthIssue[]
}

// מרווח ביטחון אחרי שעת השליחה לפני שמדווחים (send-triggers רץ כל 15 דקות).
const GRACE_AFTER_SEND_MS = 30 * 60 * 1000
// אחרי לחיצה, drip (כל 5 דקות) יוצר את ה-deliveries — נותנים לו זמן.
const GRACE_AFTER_CLICK_MS = 15 * 60 * 1000

export async function runHealthCheck(db: AppDB, now: Date, programLengthDays: number): Promise<HealthCheckResult> {
  const participants = await db.getActiveParticipants()
  const issues: HealthIssue[] = []
  let checked = 0

  for (const participant of participants) {
    const participantRef = participant.id.slice(0, 8)
    let dayNumber = 0
    try {
      const todayDate = getDateStringInZone(now, participant.timezone)
      dayNumber = calculateProgramDayNumber(participant.day1_date, todayDate)
      if (dayNumber < 1 || dayNumber > programLengthDays) continue

      // עדיין לא עבר זמן השליחה (+ מרווח) לפי השעון המקומי של הנרשמת — מוקדם מדי לדווח.
      const reportAfter = combineDateAndTimeInZone(todayDate, sendTimeFor(todayDate), participant.timezone).getTime() + GRACE_AFTER_SEND_MS
      if (now.getTime() < reportAfter) continue

      checked++
      const contentDay = await db.getContentDay(dayNumber)
      const messages = contentDay ? await db.getMessagesForContentDay(dayNumber, participant.content_version_id) : []
      if (!contentDay || messages.length === 0) {
        issues.push({ kind: 'no_content', participantRef, dayNumber })
        continue
      }

      const trigger = await db.findDailyTrigger(participant.id, todayDate)
      if (!trigger) {
        issues.push({ kind: 'no_trigger', participantRef, dayNumber })
        continue
      }
      if (!trigger.trigger_sent_at) {
        issues.push({ kind: 'trigger_not_sent', participantRef, dayNumber })
        continue
      }
      if (trigger.clicked_at && now.getTime() - new Date(trigger.clicked_at).getTime() > GRACE_AFTER_CLICK_MS) {
        const deliveries = await db.getDeliveriesForTrigger(trigger.id)
        if (deliveries.length === 0) issues.push({ kind: 'no_deliveries_after_click', participantRef, dayNumber })
      }
    } catch {
      // SECURITY: לא מדפיסים את השגיאה המקורית (עלולה לכלול פרטי חיבור/שאילתה).
      issues.push({ kind: 'check_error', participantRef, dayNumber })
    }
  }

  return { checked, issues }
}
