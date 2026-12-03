// טבלת מנחות: פרטי קשר של כל מנחה (נשלחים בהתראות ב-Make) + עריכה.
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { DashboardHeader } from '@/components/dashboard-header'
import { pageWrapperStyle, BRAND, buttonPrimaryStyle } from '@/lib/brand'
import { listMentorsWithContact } from './actions'
import { MentorsTable } from './mentors-table'

export default async function MentorsPage() {
  const mentors = await listMentorsWithContact()
  if (!mentors) redirect('/login')
  return (
    <>
      <DashboardHeader active="mentors" />
      <main style={pageWrapperStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h1>מנחות</h1>
          <Link href="/mentors/new" style={{ ...buttonPrimaryStyle, textDecoration: 'none' }}>
            + מנחה חדשה
          </Link>
        </div>
        <p style={{ color: BRAND.greenMuted }}>הטלפון והאימייל כאן הם אלה שנשלחים ב-Make בהתראות למנחה. שינוי הטלפון לא משנה את הסיסמה.</p>
        <MentorsTable mentors={mentors} />
      </main>
    </>
  )
}
