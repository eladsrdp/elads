'use client'

import { useState } from 'react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { createSupabaseQuestionnairesDataSource, type QuestionnaireRecord } from '@/lib/questionnaires-data-source'
import { BRAND, buttonPrimaryStyle, buttonDangerStyle } from '@/lib/brand'

const inputStyle = {
  padding: '6px 10px',
  border: `1px solid ${BRAND.greenMuted}`,
  borderRadius: 8,
  fontSize: 14,
} as const

function sortRows(rows: QuestionnaireRecord[]): QuestionnaireRecord[] {
  return [...rows].sort((a, b) => a.week_number - b.week_number || a.questionnaire_number - b.questionnaire_number)
}

export function QuestionnairesTable({ initialRows }: { initialRows: QuestionnaireRecord[] }) {
  const [rows, setRows] = useState(initialRows)
  const [number, setNumber] = useState('')
  const [week, setWeek] = useState('')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const dataSource = createSupabaseQuestionnairesDataSource(createSupabaseBrowserClient())

  async function handleSave() {
    const questionnaireNumber = Number(number)
    const weekNumber = Number(week)
    if (!Number.isInteger(questionnaireNumber) || questionnaireNumber < 1 || !Number.isInteger(weekNumber) || weekNumber < 1) {
      setError('מספר שאלון ומספר שבוע חייבים להיות מספרים שלמים חיוביים')
      return
    }
    const cleanUrl = url.trim() ? url.trim() : null
    // SECURITY: רק https — אותו כלל כמו ה-CHECK ב-DB (מיגרציה 0013), כדי שלא יוצג javascript:/data: כקישור.
    if (cleanUrl !== null && !/^https:\/\/\S+$/.test(cleanUrl)) {
      setError('הקישור חייב להתחיל ב-https:// ולא להכיל רווחים')
      return
    }
    setError(null)
    const cleanTitle = title.trim() ? title.trim() : null
    try {
      await dataSource.save({ questionnaireNumber, weekNumber, title: cleanTitle, url: cleanUrl })
      setRows((prev) =>
        sortRows([
          ...prev.filter((r) => r.questionnaire_number !== questionnaireNumber),
          { questionnaire_number: questionnaireNumber, week_number: weekNumber, title: cleanTitle, url: cleanUrl },
        ]),
      )
      setNumber('')
      setWeek('')
      setTitle('')
      setUrl('')
    } catch {
      setError('השמירה נכשלה — נסי שוב')
    }
  }

  async function handleRemove(questionnaireNumber: number) {
    setError(null)
    try {
      await dataSource.remove(questionnaireNumber)
      setRows((prev) => prev.filter((r) => r.questionnaire_number !== questionnaireNumber))
    } catch {
      setError('המחיקה נכשלה — נסי שוב')
    }
  }

  return (
    <div>
      <p style={{ color: BRAND.greenMuted }}>
        מספר השאלון הוא המספר ש-Make שולח ב-<code>questionnaireNumber</code>. שאלון שלא רשום כאן ישויך לשבוע הנוכחי של הנרשמת.
        הזנת מספר קיים מעדכנת אותו.
      </p>
      <div style={{ display: 'flex', gap: 8, margin: '16px 0', flexWrap: 'wrap', alignItems: 'center' }}>
        <input style={{ ...inputStyle, width: 110 }} placeholder="מס' שאלון" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} />
        <input style={{ ...inputStyle, width: 90 }} placeholder="שבוע" inputMode="numeric" value={week} onChange={(e) => setWeek(e.target.value)} />
        <input style={{ ...inputStyle, flex: 1, minWidth: 160 }} placeholder="שם השאלון (אופציונלי)" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <input
          style={{ ...inputStyle, flex: 1, minWidth: 200, direction: 'ltr' }}
          placeholder="קישור לשאלון (https://...)"
          type="url"
          value={url}
          maxLength={2000}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button style={buttonPrimaryStyle} onClick={handleSave}>
          שמירה
        </button>
      </div>
      {error && <p style={{ color: BRAND.copper }}>{error}</p>}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: BRAND.paper }}>
            <th style={{ textAlign: 'right', color: BRAND.greenDark, padding: '8px 6px' }}>שבוע</th>
            <th style={{ textAlign: 'right', color: BRAND.greenDark, padding: '8px 6px' }}>שאלון</th>
            <th style={{ textAlign: 'right', color: BRAND.greenDark, padding: '8px 6px' }}>שם</th>
            <th style={{ textAlign: 'right', color: BRAND.greenDark, padding: '8px 6px' }}>קישור</th>
            <th style={{ padding: '8px 6px' }}></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.questionnaire_number} style={{ borderTop: `1px solid ${BRAND.border}` }}>
              <td style={{ padding: '6px' }}>{r.week_number}</td>
              <td style={{ padding: '6px' }}>{r.questionnaire_number}</td>
              <td style={{ padding: '6px' }}>{r.title ?? '—'}</td>
              <td style={{ padding: '6px' }}>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noreferrer" style={{ color: BRAND.greenDark }}>
                    פתיחה
                  </a>
                ) : (
                  '—'
                )}
              </td>
              <td style={{ padding: '6px' }}>
                <button style={buttonDangerStyle} onClick={() => handleRemove(r.questionnaire_number)}>
                  מחיקה
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p style={{ color: BRAND.greenMuted }}>עדיין לא הוגדרו שאלונים.</p>}
    </div>
  )
}
