// Webhook מילוי שאלון שבועי — Make.com קורא לזה בכל מילוי (Fillout). שומר שהמשפחה מילאה את
// השאלון (לדשבורד ולתזכורות), את התשובות עצמן (כדי שהמנחה תראה אותן בלי להיכנס ל-Fillout),
// ואת השאלה ללייב אם צורפה.
// השבוע נקבע מטבלת questionnaires (שאלון→שבוע); אם השאלון לא רשום שם — נגזר מיום-התוכנית של הנרשמת.
// SECURITY: חשוף לאינטרנט, מוגן ב-MAKE_WEBHOOK_SECRET. answers עלול להכיל מידע אישי — נשמר
// רק ב-DB (RLS למנחות), לא נרשם ללוגים ולא מוחזר בתשובה.
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { calculateProgramDayNumber, calculateWeekNumber, getDateStringInZone } from '@/engine/domain/scheduling'
import { getDb, getMentorNotifier } from '@/engine/app-context'
import { notifyMentor } from '@/engine/jobs/mentor-notify'
import { engineEnv } from '@/engine/env'

const MAX_ANSWERS_BYTES = 100_000

const QuestionnaireCompletedSchema = z.object({
  phone: z.string().min(1),
  questionnaireNumber: z.number().int().positive(),
  // מפתח = טקסט השאלה, ערך = התשובה (כפי ש-Make מרכיב מ-Fillout).
  answers: z.record(z.string(), z.unknown()).optional(),
  liveQuestion: z.string().trim().max(2000).optional(),
})

function significantPhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-9)
}

export async function POST(request: Request) {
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
  const parsed = QuestionnaireCompletedSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }
  if (parsed.data.answers && JSON.stringify(parsed.data.answers).length > MAX_ANSWERS_BYTES) {
    return NextResponse.json({ error: 'גוף בקשה גדול מדי' }, { status: 413 })
  }

  const db = await getDb()
  const participants = await db.getActiveParticipants()
  const participant = participants.find((p) => significantPhoneDigits(p.phone) === significantPhoneDigits(parsed.data.phone))
  if (!participant) {
    return NextResponse.json({ error: 'מספר הטלפון לא נמצא' }, { status: 404 })
  }

  let weekNumber = await db.getQuestionnaireWeek(parsed.data.questionnaireNumber)
  if (weekNumber === undefined) {
    const today = getDateStringInZone(new Date(), participant.timezone)
    weekNumber = Math.max(1, calculateWeekNumber(calculateProgramDayNumber(participant.day1_date, today)))
  }

  await db.upsertQuestionnaireResponse({
    participantId: participant.id,
    questionnaireNumber: parsed.data.questionnaireNumber,
    weekNumber,
    answers: parsed.data.answers ?? null,
  })

  const liveQuestion = parsed.data.liveQuestion
  if (liveQuestion) {
    await db.createLiveQuestion({ participantId: participant.id, question: liveQuestion, source: 'weekly', weekNumber })
  }

  // התראה למנחה — best-effort: כשל בשליחה לא מכשיל את שמירת השאלון (Make לא צריך לנסות שוב).
  try {
    await notifyMentor(db, getMentorNotifier(), {
      participant,
      event: 'questionnaire_filled',
      refKey: String(parsed.data.questionnaireNumber),
      now: new Date(),
    })
  } catch {
    // SECURITY: בלי הדפסת השגיאה — עלולה לכלול את כתובת ה-webhook.
  }

  return NextResponse.json({ weekNumber }, { status: 201 })
}
