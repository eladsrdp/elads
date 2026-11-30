// ריצת בוקר — שולחת ל-Make את הודעת הטריגר (תבנית מאושרת + כפתור) לכל daily_trigger
// שנוצר היום ועדיין לא נשלח. ה-button_payload הוא ה-id של ה-trigger עצמו — ראו design doc
// "עקרון מרכזי": לחיצה על הכפתור הזה תשחרר בעתיד רק את היום הספציפי הזה.
import type { AppDB } from '../repository/interface'
import type { MakeClient } from '../make/client'
import { calculateWeekNumber, getCandidateLocalDates, getDateStringInZone, hasReachedLocalTime } from '../domain/scheduling'

// שעת שליחת הודעת הבוקר, בזמן המקומי של כל נרשמת. בשבת ("מוצ״ש" בתוכן) הטריגר נשלח רק במוצאי
// שבת — במקום job נפרד ב-cron-job.org ביום שבת (שהיה מבוסס על שעון ישראל ולא מתאים לאזורי זמן אחרים).
const MORNING_SEND_TIME = '06:45'
const SATURDAY_SEND_TIME = '21:00'
const SATURDAY_INDEX = 6

export function sendTimeFor(calendarDate: string): string {
  const weekday = new Date(`${calendarDate}T00:00:00Z`).getUTCDay()
  return weekday === SATURDAY_INDEX ? SATURDAY_SEND_TIME : MORNING_SEND_TIME
}

export interface SendTriggersResult {
  sent: number
  errors: Array<{ dailyTriggerId: string; error: string }>
}

// תואם למינוח בתוכן עצמו: "יום ראשון".."יום שישי", אבל שבת נקראת "מוצ״ש" בתוכן
// (לא "יום שבת") — ראו הודעות ה-מוצ"ש בטבלת התוכן.
const DAY_OF_WEEK_HE = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'מוצ"ש']

export async function sendMorningTriggers(
  db: AppDB,
  makeClient: MakeClient,
  now: Date,
): Promise<SendTriggersResult> {
  // calendar_date הוא תאריך *מקומי* של הנרשמת, ולכן אוספים מועמדים משלושה תאריכים סמוכים
  // ומסננים פר-נרשמת (תאריך מקומי = calendar_date, והשעה המקומית כבר ≥ 06:45).
  const candidates = (await Promise.all(getCandidateLocalDates(now).map((d) => db.getUnsentDailyTriggers(d)))).flat()
  const triggers = []
  for (const trigger of candidates) {
    const owner = await db.getParticipant(trigger.participant_id)
    if (!owner) continue
    if (getDateStringInZone(now, owner.timezone) !== trigger.calendar_date) continue
    if (!hasReachedLocalTime(now, sendTimeFor(trigger.calendar_date), owner.timezone)) continue
    triggers.push(trigger)
  }
  let sent = 0
  const errors: SendTriggersResult['errors'] = []

  for (const trigger of triggers) {
    // מבודד לכידת שגיאות פר-trigger — שלא כמו generate-daily/drip, הריצה הזו לא
    // חוזרת על אותו תאריך למחרת (getUnsentDailyTriggers מסונן לפי calendar_date מדויק),
    // אז כשל שלא נבלע יבטל את שאר הריצה בלי אף הזדמנות תיקון עצמי.
    try {
      const participant = await db.getParticipant(trigger.participant_id)
      if (!participant) continue

      const dayOfWeekName = DAY_OF_WEEK_HE[new Date(`${trigger.calendar_date}T00:00:00Z`).getUTCDay()]
      const weekNumber = calculateWeekNumber(trigger.content_day_number)

      await makeClient.sendMorningTrigger({
        phone: participant.phone,
        fullName: participant.full_name,
        dayOfWeekName,
        weekNumber,
        buttonPayload: trigger.id,
      })
      await db.markDailyTriggerSent(trigger.id, new Date().toISOString())
      sent++
    } catch (err) {
      errors.push({ dailyTriggerId: trigger.id, error: err instanceof Error ? err.message : String(err) })
    }
  }

  return { sent, errors }
}
