// דשבורד כללי — ארבעה מספרים: מנויות פעילות, שסיימו, לא פעילות 4+ ימים, שאלות פתוחות ללייב.
import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseMentorDataSource } from '@/lib/mentor-data-source'
import { createSupabaseLiveQuestionsDataSource } from '@/lib/live-questions-data-source'
import { buildDashboardSummary, buildParticipantList, INACTIVE_ALERT_STREAK } from '@/lib/mentor-view'
import { DashboardHeader } from '@/components/dashboard-header'
import { BRAND, pageWrapperStyle } from '@/lib/brand'

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient()
  const [participants, questions] = await Promise.all([
    buildParticipantList(createSupabaseMentorDataSource(supabase), new Date()),
    createSupabaseLiveQuestionsDataSource(supabase).listLiveQuestions(),
  ])
  const s = buildDashboardSummary(participants, questions)

  const cards = [
    { label: 'מנויות פעילות', value: s.active, href: '/participants', color: BRAND.greenDark },
    { label: 'סיימו את התוכנית', value: s.completed, href: '/participants', color: BRAND.greenMuted },
    {
      label: `לא לחצו ${INACTIVE_ALERT_STREAK}+ ימים`,
      value: s.inactive,
      href: '/activity',
      color: s.inactive > 0 ? '#B3261E' : BRAND.greenDark,
    },
    { label: 'הצטרפו בחודש האחרון', value: s.joinedLastMonth, href: '/participants', color: BRAND.greenDark },
    { label: 'שאלות פתוחות ללייב', value: s.openLiveQuestions, href: '/live-questions', color: BRAND.copper },
  ]

  return (
    <>
      <DashboardHeader active="dashboard" />
      <main style={pageWrapperStyle}>
        <h1>דשבורד</h1>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
          {cards.map((c) => (
            <Link
              key={c.label}
              href={c.href}
              style={{
                display: 'block',
                padding: 20,
                background: BRAND.white,
                border: `1px solid ${BRAND.border}`,
                borderRadius: 14,
                textDecoration: 'none',
              }}
            >
              <div style={{ fontSize: 40, fontWeight: 700, color: c.color }}>{c.value}</div>
              <div style={{ color: BRAND.greenMuted, marginTop: 4 }}>{c.label}</div>
            </Link>
          ))}
        </div>
      </main>
    </>
  )
}
