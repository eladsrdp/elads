'use client'

import { useState } from 'react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { createSupabaseLiveQuestionsDataSource, type LiveQuestionItem } from '@/lib/live-questions-data-source'
import { BRAND } from '@/lib/brand'

const SOURCE_LABELS = { weekly: 'שאלון שבועי', standalone: 'טופס ללייב' } as const

// DD/MM/YYYY לפי שעון ישראל (לא לפי UTC).
function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)
}

export function LiveQuestionsList({ initialQuestions }: { initialQuestions: LiveQuestionItem[] }) {
  const [questions, setQuestions] = useState(initialQuestions)
  const [showAnswered, setShowAnswered] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dataSource = createSupabaseLiveQuestionsDataSource(createSupabaseBrowserClient())

  async function toggle(q: LiveQuestionItem) {
    setError(null)
    try {
      await dataSource.setAnswered(q.id, !q.isAnswered)
      setQuestions((prev) => prev.map((x) => (x.id === q.id ? { ...x, isAnswered: !x.isAnswered } : x)))
    } catch {
      setError('העדכון נכשל — נסי שוב')
    }
  }

  const visible = questions.filter((q) => showAnswered || !q.isAnswered)
  const openCount = questions.filter((q) => !q.isAnswered).length

  return (
    <div>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', margin: '12px 0', color: BRAND.greenDark }}>
        <span>{openCount} שאלות פתוחות</span>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}>
          <input type="checkbox" checked={showAnswered} onChange={(e) => setShowAnswered(e.target.checked)} />
          הצג גם שאלות שנענו
        </label>
      </div>
      {error && <p style={{ color: BRAND.copper }}>{error}</p>}
      {visible.length === 0 && <p style={{ color: BRAND.greenMuted }}>אין שאלות להצגה.</p>}
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
        {visible.map((q) => (
          <li
            key={q.id}
            style={{
              background: BRAND.white,
              border: `1px solid ${BRAND.border}`,
              borderRadius: 10,
              padding: 12,
              opacity: q.isAnswered ? 0.6 : 1,
            }}
          >
            <div style={{ marginBottom: 6, whiteSpace: 'pre-wrap' }}>{q.question}</div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 13, color: BRAND.greenMuted, flexWrap: 'wrap' }}>
              <span>{q.participantName}</span>
              <span>{SOURCE_LABELS[q.source]}</span>
              {q.weekNumber !== null && <span>שבוע {q.weekNumber}</span>}
              <span>{formatDate(q.createdAt)}</span>
              <label style={{ marginRight: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={q.isAnswered} onChange={() => toggle(q)} />
                נענתה בלייב
              </label>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
