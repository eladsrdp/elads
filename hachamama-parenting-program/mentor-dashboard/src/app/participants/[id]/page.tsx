// hachamama-parenting-program/mentor-dashboard/src/app/participants/[id]/page.tsx
import { notFound } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseMentorDataSource } from '@/lib/mentor-data-source'
import { buildParticipantDetail } from '@/lib/mentor-view'
import { DashboardHeader } from '@/components/dashboard-header'
import { formatDateIL } from '@/lib/program-day'
import { pageWrapperStyle, BRAND } from '@/lib/brand'
import { ParticipantDetailContent } from './participant-detail-content'
import { WeeksTable } from './weeks-table'

export default async function ParticipantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createSupabaseServerClient()
  const dataSource = createSupabaseMentorDataSource(supabase)
  const [detail, mentors, userResult] = await Promise.all([
    buildParticipantDetail(dataSource, id),
    dataSource.listMentors(),
    supabase.auth.getUser(),
  ])
  if (!detail) notFound()
  const mentorUserId = userResult.data.user?.id ?? null
  const mentorName = mentors.find((m) => m.user_id === detail.assignedMentorId)?.full_name ?? null

  return (
    <>
      <DashboardHeader active="participants" />
      <main style={pageWrapperStyle}>
        <h1>{detail.fullName}</h1>
        <p style={{ color: BRAND.greenDark, fontWeight: 600, margin: '4px 0' }}>
          {detail.positionLabel || 'עוד לא התחילה'}
          {mentorName ? ` · מנחה: ${mentorName}` : ' · ללא מנחה מוצמדת'}
        </p>
        <p style={{ color: BRAND.greenMuted }}>
          טלפון: {detail.phone} | סטטוס: {detail.status} | יום 1: {detail.day1Date}
        </p>
        <ParticipantDetailContent detail={detail} mentors={mentors} />
        <h2 style={{ marginTop: 24 }}>שבועות</h2>
        <WeeksTable participantId={detail.id} weeks={detail.weeks} mentorUserId={mentorUserId} />
        {detail.questionnaires.length > 0 && (
          <>
            <h2 style={{ marginTop: 24 }}>שאלונים שמולאו</h2>
            {detail.questionnaires.map((q) => (
              <details key={q.questionnaireNumber} style={{ marginBottom: 8 }}>
                <summary style={{ cursor: 'pointer', color: BRAND.greenDark }}>
                  שאלון {q.questionnaireNumber} (שבוע {q.weekNumber}) — {formatDateIL(q.submittedAt)}
                </summary>
                {q.answers.length === 0 ? (
                  <p style={{ color: BRAND.greenMuted }}>לא נשמרו תשובות.</p>
                ) : (
                  <dl>
                    {q.answers.map((a) => (
                      <div key={a.question} style={{ marginBottom: 6 }}>
                        <dt style={{ fontWeight: 600 }}>{a.question}</dt>
                        <dd style={{ margin: 0 }}>{a.answer}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </details>
            ))}
          </>
        )}
        {detail.videoSubmissions.length > 0 && (
          <>
            <h2 style={{ marginTop: 24 }}>סרטונים שהועלו</h2>
            <ul>
              {detail.videoSubmissions.map((v) => (
                <li key={v.id}>
                  <a href={v.videoUrl} target="_blank" rel="noreferrer" style={{ color: BRAND.greenDark }}>
                    צפייה בסרטון
                  </a>
                  {' — '}
                  {v.submittedAt}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  )
}
