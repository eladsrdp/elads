// Webhook שאלה ללייב — Make.com קורא לזה כשמישהי ממלאת את טופס "שלחו שאלות ללייב" (Fillout).
// השאלות נאספות בטבלת live_questions ומוצגות למנחות במסך /live-questions.
// SECURITY: חשוף לאינטרנט, מוגן בסוד משותף (MAKE_WEBHOOK_SECRET, אותו צרכן כמו שאר ה-webhooks).
import { NextResponse } from 'next/server'
import { withActivityLog } from '@/engine/logging/activity-log'
import { z } from 'zod'
import { getDb } from '@/engine/app-context'
import { engineEnv } from '@/engine/env'

const LiveQuestionSchema = z.object({
  phone: z.string().min(1),
  question: z.string().trim().min(1).max(2000),
})

// זהה ל-goal-answer/video-submit (כפילות מכוונת וקטנה — לא shared package).
function significantPhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-9)
}

async function handlePOST(request: Request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${engineEnv.MAKE_WEBHOOK_SECRET}`) {
    return NextResponse.json({ error: 'לא מורשה' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }
  const parsed = LiveQuestionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }

  const db = await getDb()
  const participants = await db.getActiveParticipants()
  const participant = participants.find((p) => significantPhoneDigits(p.phone) === significantPhoneDigits(parsed.data.phone))
  if (!participant) {
    return NextResponse.json({ error: 'מספר הטלפון לא נמצא' }, { status: 404 })
  }

  const row = await db.createLiveQuestion({
    participantId: participant.id,
    question: parsed.data.question,
    source: 'standalone',
    weekNumber: null,
  })
  return NextResponse.json({ liveQuestionId: row.id }, { status: 201 })
}

export const POST = withActivityLog('webhook:live-question', 'inbound', handlePOST)
