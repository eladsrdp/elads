'use server'
// קישור חתום קצר-מועד ל-PDF של נרשמת. הקובץ בבאקט פרטי — אין URL ציבורי.
// SECURITY: הבדיקה שהמבקש הוא מנחה נעשית ע"י RLS: השורה ב-participant_files נקראת עם ה-session של
// המשתמש, ורק מנחות רואות שורות שם. אחרי זה בלבד נוצר הקישור (service role) ל-60 שניות.
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getPrivateFileStorage } from '@/engine/app-context'

const SIGNED_URL_TTL_SECONDS = 60
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function getParticipantPdfUrl(fileId: string): Promise<{ url: string } | { error: string }> {
  if (!UUID_RE.test(fileId)) return { error: 'קובץ לא תקין' }

  const supabase = await createSupabaseServerClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { error: 'לא מחוברת' }

  const { data, error } = await supabase.from('participant_files').select('storage_path').eq('id', fileId).maybeSingle()
  if (error || !data) return { error: 'הקובץ לא נמצא' }

  try {
    const url = await getPrivateFileStorage().createSignedUrl(data.storage_path as string, SIGNED_URL_TTL_SECONDS)
    return { url }
  } catch {
    // לא מחזירים פרטי שגיאה פנימיים למסך.
    return { error: 'יצירת הקישור נכשלה — נסי שוב' }
  }
}
