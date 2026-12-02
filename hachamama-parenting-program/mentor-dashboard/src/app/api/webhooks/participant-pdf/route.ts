// Webhook העלאת PDF של תשובות שאלון — Make.com ממיר את תשובות השאלון ל-PDF ושולח לכאן (multipart).
// הקובץ נשמר בבאקט פרטי ומשויך לנרשמת (לפי טלפון) ולשאלון; המנחות רואות אותו בדף הנרשמת.
// SECURITY: חשוף לאינטרנט, מוגן ב-MAKE_WEBHOOK_SECRET. הקובץ מכיל מידע אישי — נשמר בבאקט פרטי
// (אין URL ציבורי), לא נרשם ללוגים. ולידציה: גודל מרבי, magic bytes של PDF, שם אקראי בצד שרת.
import { NextResponse } from 'next/server'
import { calculateProgramDayNumber, calculateWeekNumber, getDateStringInZone } from '@/engine/domain/scheduling'
import { significantPhoneDigits } from '@/engine/domain/phone'
import { getDb, getPrivateFileStorage } from '@/engine/app-context'
import { engineEnv } from '@/engine/env'

// Vercel מגביל גוף בקשה ל-4.5MB; PDF של שאלון קטן בהרבה.
const MAX_PDF_BYTES = 4 * 1024 * 1024
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] // "%PDF-"

function looksLikePdf(bytes: Uint8Array): boolean {
  return bytes.length >= PDF_MAGIC.length && PDF_MAGIC.every((b, i) => bytes[i] === b)
}

// שם המקור נשמר רק לתצוגה; לא משמש בנתיב האחסון. מסירים נתיב ותווי בקרה.
function cleanOriginalName(name: string): string | null {
  const base = name.split(/[\\/]/).pop() ?? ''
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200)
  return cleaned || null
}

export async function POST(request: Request) {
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

  return NextResponse.json({ fileId: row.id, weekNumber }, { status: 201 })
}
