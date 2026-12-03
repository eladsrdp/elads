// hachamama-parenting-program/mentor-dashboard/src/app/mentors/actions.ts
'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { engineEnv } from '@/engine/env'
import { createSupabaseServerClient } from '@/lib/supabase/server'

// ---- עריכת פרטי מנחה (טבלת /mentors) ----
// SECURITY: רק מנחה מחוברת (יש לה שורה ב-mentors, נבדק ב-RLS "select self") יכולה לקרוא/לערוך.
// העריכה עצמה בשרת עם service role. הסיסמה לא משתנה בעריכה (גם לא כשהטלפון משתנה).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PHONE_RE = /^\+?[0-9][0-9\s-]{6,19}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface MentorRow {
  userId: string
  fullName: string
  phone: string
  email: string
}

async function isCurrentUserMentor(): Promise<boolean> {
  const supabase = await createSupabaseServerClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return false
  const { data } = await supabase.from('mentors').select('user_id').eq('user_id', userData.user.id).maybeSingle()
  return !!data
}

export async function listMentorsWithContact(): Promise<MentorRow[] | null> {
  if (!(await isCurrentUserMentor())) return null
  if (!engineEnv.SUPABASE_URL || !engineEnv.SUPABASE_SERVICE_KEY) return null
  const admin = createClient(engineEnv.SUPABASE_URL, engineEnv.SUPABASE_SERVICE_KEY)
  const [mentorsResult, users] = await Promise.all([
    admin.from('mentors').select('user_id, full_name, phone').order('full_name', { ascending: true }),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ])
  if (mentorsResult.error || users.error) return null
  const emails = new Map(users.data.users.map((u) => [u.id, u.email ?? '']))
  return (mentorsResult.data ?? []).map((m) => ({
    userId: m.user_id as string,
    fullName: m.full_name as string,
    phone: (m.phone as string | null) ?? '',
    email: emails.get(m.user_id as string) ?? '',
  }))
}

export async function updateMentor(
  userId: string,
  input: { fullName: string; phone: string; email: string },
): Promise<{ ok: true } | { error: string }> {
  if (!UUID_RE.test(userId)) return { error: 'מנחה לא תקינה' }
  const fullName = input.fullName.trim()
  const phone = input.phone.trim()
  const email = input.email.trim().toLowerCase()
  if (!fullName || fullName.length > 100) return { error: 'שם חסר או ארוך מדי' }
  if (!PHONE_RE.test(phone)) return { error: 'מספר טלפון לא תקין' }
  if (!EMAIL_RE.test(email)) return { error: 'אימייל לא תקין' }
  if (!(await isCurrentUserMentor())) return { error: 'אין הרשאה' }
  if (!engineEnv.SUPABASE_URL || !engineEnv.SUPABASE_SERVICE_KEY) return { error: 'שגיאת הגדרות שרת' }

  const admin = createClient(engineEnv.SUPABASE_URL, engineEnv.SUPABASE_SERVICE_KEY)
  const current = await admin.auth.admin.getUserById(userId)
  if (current.error || !current.data.user) return { error: 'המנחה לא נמצאה' }

  if ((current.data.user.email ?? '').toLowerCase() !== email) {
    const { error } = await admin.auth.admin.updateUserById(userId, { email, email_confirm: true })
    if (error) return { error: error.message.includes('already') ? 'האימייל כבר בשימוש' : 'עדכון האימייל נכשל' }
  }
  const { error } = await admin.from('mentors').update({ full_name: fullName, phone }).eq('user_id', userId)
  if (error) return { error: 'העדכון נכשל — נסי שוב' }
  return { ok: true }
}

export async function createMentor(formData: FormData) {
  const fullName = formData.get('fullName')
  const email = formData.get('email')
  const phone = formData.get('phone')
  if (typeof fullName !== 'string' || typeof email !== 'string' || typeof phone !== 'string' || !fullName || !email || !phone) {
    redirect('/mentors/new?error=missing-fields')
  }
  if (!engineEnv.SUPABASE_URL || !engineEnv.SUPABASE_SERVICE_KEY) {
    redirect('/mentors/new?error=server-misconfigured')
  }

  // SECURITY: service role key — קוד server-only (Server Action), לעולם לא נחשף ללקוח.
  const admin = createClient(engineEnv.SUPABASE_URL, engineEnv.SUPABASE_SERVICE_KEY)

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: phone,
    email_confirm: true,
  })
  if (createError || !created.user) {
    const code = createError?.message.includes('already been registered') ? 'email-exists' : 'create-failed'
    redirect(`/mentors/new?error=${code}`)
  }

  const { error: insertError } = await admin.from('mentors').insert({
    user_id: created.user.id,
    full_name: fullName,
    phone,
  })
  if (insertError) {
    // לא משאירים משתמש Auth יתום אם שורת ה-mentors נכשלה.
    await admin.auth.admin.deleteUser(created.user.id)
    redirect('/mentors/new?error=create-failed')
  }

  redirect('/mentors/new?success=1')
}
