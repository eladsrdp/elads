// לקוח ל-custom webhook של Make.com — הצינור היחיד שמדבר בפועל עם WhatsApp (ראו design doc).
import { toWhatsappPhone } from '../domain/phone'
import { logActivity } from '../logging/activity-log'

export interface MakeClient {
  sendMorningTrigger(input: {
    phone: string
    fullName: string
    dayOfWeekName: string
    weekNumber: number
    buttonPayload: string
  }): Promise<void>
  sendSessionMessage(input: {
    phone: string
    bodyText: string
    mediaUrl: string | null
    mediaType: string | null
  }): Promise<void>
}

// Make/WhatsApp מצפים למספר בלי '+' מוביל (כמו wa_id של Meta) — האחסון הפנימי
// שלנו נשאר E.164 מלא ("+972...") לכל דבר אחר; זה רק בשכבת השליחה ל-Make.
function stripLeadingPlus(phone: string): string {
  return phone.startsWith('+') ? phone.slice(1) : phone
}

export function createMakeClient(webhookUrl: string): MakeClient {
  return {
    async sendMorningTrigger(input) {
      await postToMake(webhookUrl, {
        kind: 'morning_trigger',
        isTemplate: true, // תבנית מאושרת + כפתור — לא הודעת session חופשית
        ...input,
        phone: stripLeadingPlus(input.phone),
      })
    },
    async sendSessionMessage(input) {
      await postToMake(webhookUrl, {
        kind: 'session_message',
        isTemplate: false,
        ...input,
        phone: stripLeadingPlus(input.phone),
      })
    },
  }
}

// בלי timeout, קריאה תקועה ל-Make חוסמת ריצת cron שלמה (drip רץ כל 5 דקות, פר-הודעה) —
// ראו הערת code review: זה סיכון תפעולי אמיתי, לא רק היגיינה.
const MAKE_REQUEST_TIMEOUT_MS = 10_000

async function postToMake(url: string, payload: unknown): Promise<void> {
  // בלי הבדיקה הזו, MAKE_WEBHOOK_URL ריק/שגוי נכשל בתוך fetch('') עם שגיאת URL
  // גנרית של Node ("Failed to parse URL from ") — לא ברור לאופרטור מה קרה בפועל
  // (ראו code review). מכשילים מוקדם עם הודעה שמצביעה בדיוק על מקור הבעיה.
  if (!url) {
    throw new Error('MAKE_WEBHOOK_URL לא מוגדר — לא ניתן לשלוח הודעות ל-WhatsApp')
  }
  // SECURITY: ללוג נרשם רק ה-kind (לא ה-payload, לא ה-URL — ה-URL של Make הוא סוד).
  const kind = (payload as { kind?: string }).kind ?? 'unknown'
  const started = Date.now()
  let statusCode: number | undefined
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(MAKE_REQUEST_TIMEOUT_MS),
    })
    statusCode = res.status
    if (!res.ok) {
      throw new Error(`Make webhook החזיר סטטוס ${res.status}`)
    }
    await logActivity({ direction: 'outbound', source: `make:${kind}`, method: 'POST', statusCode, ok: true, durationMs: Date.now() - started })
  } catch (e) {
    await logActivity({
      direction: 'outbound',
      source: `make:${kind}`,
      method: 'POST',
      statusCode,
      ok: false,
      durationMs: Date.now() - started,
      error: e instanceof Error ? e.message : 'unknown error',
    })
    throw e
  }
}

// התראות תפעוליות (למשל "הודעה מתוזמנת לא נשלחה") — webhook נפרד ב-Make שמעביר לאלעד
// WhatsApp/מייל. ה-payload לא כולל שם/טלפון של נרשמת (PII), רק מזהה קצר וסיבה.
export interface AlertClient {
  sendAlert(input: { text: string; issues: Array<Record<string, string | number>> }): Promise<void>
}

export function createAlertClient(webhookUrl: string): AlertClient {
  return {
    async sendAlert(input) {
      await postToMake(webhookUrl, { kind: 'alert', isTemplate: false, ...input })
    },
  }
}

// התראה למנחה (מילוי שאלון / 4 ימים בלי פעילות) — נשלחת לאותו webhook כמו ההודעות, עם kind="mentor_notification".
// ב-Make מפצלים לפי kind (פילטר) ושולחים מייל ו/או וואטסאפ למנחה.
// SECURITY: כולל שם נרשמת ופרטי קשר של מנחה; הולך רק ל-webhook שלנו, לא נרשם ללוגים.
export interface MentorNotification {
  event: 'questionnaire_filled' | 'inactive_4_days'
  participantName: string
  /** השבוע הנוכחי של הנרשמת בתוכנית (לא בהכרח שבוע השאלון). */
  weekNumber: number
  dayNumber: number
  /** רק ב-questionnaire_filled: מספר השאלון ושבוע השאלון (יכול להיות שונה מהשבוע הנוכחי). */
  questionnaireNumber?: number
  questionnaireWeek?: number
  /** null = אין מנחה מוצמדת; ב-Make מנתבים לברירת מחדל. */
  mentor: { name: string; phone: string | null; email: string | null } | null
}

export interface MentorNotifier {
  notify(input: MentorNotification): Promise<void>
}

export function createMentorNotifier(webhookUrl: string): MentorNotifier {
  return {
    async notify(input) {
      // הטלפון של המנחה נשלח בפורמט 972 בלי '+' (כמו מספרי הנרשמות).
      const mentor = input.mentor ? { ...input.mentor, phone: input.mentor.phone ? toWhatsappPhone(input.mentor.phone) : null } : null
      await postToMake(webhookUrl, { kind: 'mentor_notification', isTemplate: false, ...input, mentor })
    },
  }
}

export interface FakeMakeClient extends MakeClient {
  morningTriggersSent: Array<{ phone: string; fullName: string; dayOfWeekName: string; weekNumber: number; buttonPayload: string }>
  sessionMessagesSent: Array<{ phone: string; bodyText: string; mediaUrl: string | null; mediaType: string | null }>
}

/** תחליף-בדיקה ל-MakeClient — לא מבצע HTTP, רק רושם מה נשלח. לשימוש ב-jobs tests. */
export function createFakeMakeClient(): FakeMakeClient {
  const morningTriggersSent: FakeMakeClient['morningTriggersSent'] = []
  const sessionMessagesSent: FakeMakeClient['sessionMessagesSent'] = []
  return {
    morningTriggersSent,
    sessionMessagesSent,
    async sendMorningTrigger(input) {
      morningTriggersSent.push(input)
    },
    async sendSessionMessage(input) {
      sessionMessagesSent.push(input)
    },
  }
}
