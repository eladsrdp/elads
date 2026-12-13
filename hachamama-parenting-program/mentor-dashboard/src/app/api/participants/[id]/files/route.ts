// העלאה ידנית של PDF לנרשמת מהדשבורד (מנחה מחוברת). multipart: week (מספר שבוע), file.
// SECURITY: האימות הוא session של המנחה; הבדיקה שהיא מנחה נעשית ע"י RLS — אם השורה של הנרשמת
// לא נקראת עם ה-session, אין הרשאה. הקובץ נשמר בבאקט פרטי בנתיב אקראי, אחרי בדיקת magic bytes וגודל.
import { NextResponse } from 'next/server'
import { withActivityLog } from '@/engine/logging/activity-log'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getDb, getPrivateFileStorage } from '@/engine/app-context'
import { MAX_PDF_BYTES, looksLikePdf, cleanOriginalName } from '@/engine/domain/pdf'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_WEEK = 60

async function handlePOST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'נרשמת לא תקינה' }, { status: 400 })

  const supabase = await createSupabaseServerClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return NextResponse.json({ error: 'לא מחוברת' }, { status: 401 })
  const { data: visible } = await supabase.from('participants').select('id').eq('id', id).maybeSingle()
  if (!visible) return NextResponse.json({ error: 'אין הרשאה' }, { status: 403 })

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }
  const week = Number(form.get('week'))
  const file = form.get('file')
  if (!Number.isInteger(week) || week < 1 || week > MAX_WEEK || !(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'גוף בקשה לא תקין' }, { status: 400 })
  }
  if (file.size > MAX_PDF_BYTES) return NextResponse.json({ error: 'הקובץ גדול מדי (עד 4MB)' }, { status: 413 })

  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!looksLikePdf(bytes)) return NextResponse.json({ error: 'הקובץ אינו PDF' }, { status: 415 })

  const storagePath = `${id}/${crypto.randomUUID()}.pdf`
  const storage = getPrivateFileStorage()
  await storage.upload(storagePath, bytes, 'application/pdf')
  const db = await getDb()
  try {
    const row = await db.createParticipantFile({
      participantId: id,
      questionnaireNumber: week, // העלאה ידנית: מספר השאלון = מספר השבוע
      weekNumber: week,
      storagePath,
      originalName: cleanOriginalName(file.name),
      sizeBytes: bytes.length,
    })
    return NextResponse.json({ fileId: row.id, weekNumber: week }, { status: 201 })
  } catch {
    await storage.remove(storagePath).catch(() => {}) // לא משאירים קובץ יתום באחסון
    return NextResponse.json({ error: 'השמירה נכשלה' }, { status: 500 })
  }
}

export const POST = withActivityLog('dashboard:upload-file', 'inbound', handlePOST)
