// Webhook העלאת PDF של תשובות שאלון — Make.com ממיר את תשובות השאלון ל-PDF ושולח לכאן (multipart).
// הקובץ נשמר בבאקט פרטי ומשויך לנרשמת (לפי טלפון) ולשאלון; המנחות רואות אותו בדף הנרשמת.
// SECURITY: חשוף לאינטרנט, מוגן ב-MAKE_WEBHOOK_SECRET. הקובץ מכיל מידע אישי — נשמר בבאקט פרטי
// (אין URL ציבורי), לא נרשם ללוגים. ולידציה: גודל מרבי, magic bytes של PDF, שם אקראי בצד שרת.
import { NextResponse } from 'next/server'
import { withActivityLog } from '@/engine/logging/activity-log'
import { calculateProgramDayNumber, calculateWeekNumber, getDateStringInZone } from '@/engine/domain/scheduling'
import { significantPhoneDigits } from '@/engine/domain/phone'
import { getDb, getMentorNotifier, getPrivateFileStorage } from '@/engine/app-context'
import { notifyMentor } from '@/engine/jobs/mentor-notify'
import { engineEnv } from '@/engine/env'
import { MAX_PDF_BYTES, looksLikePdf, cleanOriginalName } from '@/engine/domain/pdf'

async function handlePOST(request: Request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${engineEnv.MAKE_WEBHOOK_SECRET}`) {
    return NextResponse.json({ error: 'לא מורשה' }, { status: 401 })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }

  const phone = form.get('phone')
  const questionnaireNumber = Number(form.get('questionnaireNumber'))
  const file = form.get('file')
  if (
    typeof phone !== 'string' ||
    !phone ||
    !Number.isInteger(questionnaireNumber) ||
    questionnaireNumber < 1 ||
    !(file instanceof File) ||
    file.size === 0
  ) {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }
  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json({ error: 'קובץ גדול מדי' }, { status: 413 })
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!looksLikePdf(bytes)) {
    return NextResponse.json({ error: 'הקובץ אינו PDF' }, { status: 415 })
  }

  const db = await getDb()
  const participants = await db.getActiveParticipants()
  const participant = participants.find((p) => significantPhoneDigits(p.phone) === significantPhoneDigits(phone))
  if (!participant) {
    return NextResponse.json({ error: 'מספר הטלפון לא נמצא' }, { status: 404 })
  }

  let weekNumber = await db.getQuestionnaireWeek(questionnaireNumber)
  if (weekNumber === undefined) {
    const today = getDateStringInZone(new Date(), participant.timezone)
    weekNumber = Math.max(1, calculateWeekNumber(calculateProgramDayNumber(participant.day1_date, today)))
  }

  // נתיב אקראי בצד שרת: מונע path traversal ותווים בעייתיים (שם מקור בעברית).
  const storagePath = `${participant.id}/${crypto.randomUUID()}.pdf`
  await getPrivateFileStorage().upload(storagePath, bytes, 'application/pdf')
  const row = await db.createParticipantFile({
    participantId: participant.id,
    questionnaireNumber,
    weekNumber,
    storagePath,
    originalName: cleanOriginalName(file.name),
    sizeBytes: bytes.length,
  })

  // קבלת קובץ התשובות = מילוי שאלון → חיווי למנחה. best-effort: כישלון בשליחה לא מכשיל את ההעלאה (הקובץ כבר נשמר).
  try {
    await notifyMentor(db, getMentorNotifier(), {
      participant,
      event: 'questionnaire_filled',
      refKey: row.id, // כל קובץ שמתקבל = חיווי (גם העלאה חוזרת אחרי מחיקה)
      now: new Date(),
      questionnaire: { number: questionnaireNumber, week: weekNumber },
    })
  } catch {
    // SECURITY: בלי לוג של פרטי נרשמת/שגיאה גולמית.
  }

  return NextResponse.json({ fileId: row.id, weekNumber }, { status: 201 })
}

export const POST = withActivityLog('webhook:participant-pdf', 'inbound', handlePOST)
