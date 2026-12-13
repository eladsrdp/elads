// Make.com מעביר לחיצת כפתור בוקר לכאן. ראו design doc "עקרון מרכזי" — לחיצה
// משחררת רק את היום הספציפי הזה, לא כל pending שהצטבר.
import { NextResponse } from 'next/server'
import { withActivityLog } from '@/engine/logging/activity-log'
import { z } from 'zod'
import { getDb } from '@/engine/app-context'
import { engineEnv } from '@/engine/env'
import { syncDeliveriesForTrigger } from '@/engine/jobs/delivery-sync'

const ButtonClickSchema = z.object({
  phone: z.string().min(1),
  buttonPayload: z.string().min(1),
})

// Meta/WhatsApp שולח את wa_id בלי '+' (למשל "972501234567"), בעוד שההרשמה מאוחסנת
// ב-E.164 מלא ("+972501234567"). השוואת מחרוזות גולמית הייתה דוחה כל לחיצת כפתור
// אמיתית ב-403 — משווים רק ספרות.
function phoneDigitsOnly(phone: string): string {
  return phone.replace(/\D/g, '')
}

async function handlePOST(request: Request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${engineEnv.MAKE_WEBHOOK_SECRET}`) {
    return NextResponse.json({ error: 'לא מורשה' }, { status: 401 })
  }

  const parsed = ButtonClickSchema.safeParse(await request.json())
  if (!parsed.success) {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }

  const db = await getDb()

  const trigger = await db.getDailyTrigger(parsed.data.buttonPayload)
  if (!trigger) return NextResponse.json({ error: 'trigger לא נמצא' }, { status: 404 })

  const participant = await db.getParticipant(trigger.participant_id)
  if (!participant || phoneDigitsOnly(participant.phone) !== phoneDigitsOnly(parsed.data.phone)) {
    return NextResponse.json({ error: 'אימות נרשם נכשל' }, { status: 403 })
  }

  const now = new Date().toISOString()
  // ספירת לחיצות (כל לחיצה, גם חוזרת) — לדשבורד המנחות. clicked_at נשאר הלחיצה הראשונה בלבד.
  // best-effort: כשל בספירה (למשל מיגרציה 0012 עוד לא רצה) לא חוסם את שחרור ההודעות.
  await db.incrementDailyTriggerClicks(trigger.id).catch(() => {})
  if (!trigger.clicked_at) {
    await db.markDailyTriggerClicked(trigger.id, now)
  }

  // משלים deliveries להודעות שנוספו/נערכו אחרי שה-trigger נוצר (ואפילו אחרי לחיצה
  // קודמת) — כדי שהתוכן העדכני ביותר יגיע, לא רק מה שהיה קיים ב-00:05. ראו delivery-sync.ts.
  // clicked_at של האובייקט ישן (נקרא לפני ה-mark) — מעבירים את זמן הלחיצה בפועל, כדי שהודעת
  // 13:45 תדלג על מי שלוחץ אחרי 13:45.
  await syncDeliveriesForTrigger(db, { ...trigger, clicked_at: trigger.clicked_at ?? now })

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  await db.openOrExtendSessionWindow(participant.id, expiresAt)

  const dueDeliveries = await db.getPendingDeliveriesForTrigger(trigger.id, now)
  const messages = []
  for (const delivery of dueDeliveries) {
    const message = await db.getMessage(delivery.message_id)
    messages.push({
      bodyText: message?.body_text ?? '',
      mediaUrl: message?.media_url ?? null,
      mediaType: message?.media_type ?? null,
    })
    await db.markDeliverySent(delivery.id, now)
  }

  return NextResponse.json({ messages })
}

export const POST = withActivityLog('webhook:button-click', 'inbound', handlePOST)
