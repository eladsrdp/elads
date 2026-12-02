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

const iconButtonStyle = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  fontSize: 18,
  padding: '4px 8px',
  color: BRAND.greenDark,
} as const

function sortRows(rows: QuestionnaireRecord[]): QuestionnaireRecord[] {
  return [...rows].sort((a, b) => a.week_number - b.week_number || a.questionnaire_number - b.questionnaire_number)
}

interface Draft {
  number: string
  week: string
  title: string
  url: string
}

type Parsed = { ok: true; value: QuestionnaireRecord } | { ok: false; error: string }

function parseDraft(d: Draft): Parsed {
  const questionnaireNumber = Number(d.number)
  const weekNumber = Number(d.week)
  if (!Number.isInteger(questionnaireNumber) || questionnaireNumber < 1 || !Number.isInteger(weekNumber) || weekNumber < 1) {
    return { ok: false, error: 'מספר שאלון ומספר שבוע חייבים להיות מספרים שלמים חיוביים' }
  }
  const url = d.url.trim() ? d.url.trim() : null
  // SECURITY: רק https — אותו כלל כמו ה-CHECK ב-DB (מיגרציה 0013), כדי שלא יוצג javascript:/data: כקישור.
  if (url !== null && !/^https:\/\/\S+$/.test(url)) {
    return { ok: false, error: 'הקישור חייב להתחיל ב-https:// ולא להכיל רווחים' }
  }
  return {
    ok: true,
    value: { questionnaire_number: questionnaireNumber, week_number: weekNumber, title: d.title.trim() ? d.title.trim() : null, url },
  }
}

export function QuestionnairesTable({ initialRows }: { initialRows: QuestionnaireRecord[] }) {
  const [rows, setRows] = useState(initialRows)
  const [number, setNumber] = useState('')
  const [week, setWeek] = useState('')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  // עריכה בתוך השורה: מספר השאלון המקורי של השורה שנערכת + הטיוטה שלה.
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft>({ number: '', week: '', title: '', url: '' })
  const dataSource = createSupabaseQuestionnairesDataSource(createSupabaseBrowserClient())

  async function handleAdd() {
    const parsed = parseDraft({ number, week, title, url })
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    setError(null)
    const r = parsed.value
    try {
      await dataSource.save({ questionnaireNumber: r.questionnaire_number, weekNumber: r.week_number, title: r.title, url: r.url })
      setRows((prev) => sortRows([...prev.filter((x) => x.questionnaire_number !== r.questionnaire_number), r]))
      setNumber('')
      setWeek('')
      setTitle('')
      setUrl('')
    } catch {
      setError('השמירה נכשלה — נסי שוב')
    }
  }

  function startEdit(r: QuestionnaireRecord) {
    setEditing(r.questionnaire_number)
    setDraft({ number: String(r.questionnaire_number), week: String(r.week_number), title: r.title ?? '', url: r.url ?? '' })
    setError(null)
  }

  function cancelEdit() {
    setEditing(null)
    setError(null)
  }

  async function saveEdit() {
    if (editing === null) return
    const parsed = parseDraft(draft)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    const r = parsed.value
    // שינוי מספר לשאלון אחר שכבר קיים ידרוס אותו — חוסמים.
    if (r.questionnaire_number !== editing && rows.some((x) => x.questionnaire_number === r.questionnaire_number)) {
      setError(`שאלון מספר ${r.questionnaire_number} כבר קיים`)
      return
    }
    setError(null)
    try {
      await dataSource.update(editing, { questionnaireNumber: r.questionnaire_number, weekNumber: r.week_number, title: r.title, url: r.url })
      setRows((prev) => sortRows([...prev.filter((x) => x.questionnaire_number !== editing), r]))
      setEditing(null)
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

  function onEditKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter') saveEdit()
    if (e.key === 'Escape') cancelEdit()
  }

  return (
    <div>
      <p style={{ color: BRAND.greenMuted }}>
        מספר השאלון הוא המספר ש-Make שולח ב-<code>questionnaireNumber</code>. שאלון שלא רשום כאן ישויך לשבוע הנוכחי של הנרשמת.
        הזנת מספר קיים בטופס ההוספה מעדכנת אותו. לעריכה לחצי על העיפרון בשורה.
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
        <button style={buttonPrimaryStyle} onClick={handleAdd}>
          הוספה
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
          {rows.map((r) =>
            editing === r.questionnaire_number ? (
              <tr key={r.questionnaire_number} style={{ borderTop: `1px solid ${BRAND.border}`, background: BRAND.paper }}>
                <td style={{ padding: '6px' }}>
                  <input
                    style={{ ...inputStyle, width: 70 }}
                    inputMode="numeric"
                    aria-label="שבוע"
                    value={draft.week}
                    onChange={(e) => setDraft({ ...draft, week: e.target.value })}
                    onKeyDown={onEditKey}
                  />
                </td>
                <td style={{ padding: '6px' }}>
                  <input
                    style={{ ...inputStyle, width: 80 }}
                    inputMode="numeric"
                    aria-label="מספר שאלון"
                    value={draft.number}
                    onChange={(e) => setDraft({ ...draft, number: e.target.value })}
                    onKeyDown={onEditKey}
                  />
                </td>
                <td style={{ padding: '6px' }}>
                  <input
                    style={{ ...inputStyle, width: '100%' }}
                    aria-label="שם"
                    value={draft.title}
                    maxLength={200}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    onKeyDown={onEditKey}
                  />
                </td>
                <td style={{ padding: '6px' }}>
                  <input
                    style={{ ...inputStyle, width: '100%', direction: 'ltr' }}
                    aria-label="קישור"
                    value={draft.url}
                    maxLength={2000}
                    onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                    onKeyDown={onEditKey}
                  />
                </td>
                <td style={{ padding: '6px', whiteSpace: 'nowrap' }}>
                  <button style={iconButtonStyle} title="שמירה" aria-label="שמירה" onClick={saveEdit}>
                    ✓
                  </button>
                  <button style={{ ...iconButtonStyle, color: BRAND.copper }} title="ביטול" aria-label="ביטול" onClick={cancelEdit}>
                    ✕
                  </button>
                </td>
              </tr>
            ) : (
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
                <td style={{ padding: '6px', whiteSpace: 'nowrap' }}>
                  <button style={iconButtonStyle} title="עריכה" aria-label="עריכה" onClick={() => startEdit(r)}>
                    ✎
                  </button>
                  <button style={buttonDangerStyle} onClick={() => handleRemove(r.questionnaire_number)}>
                    מחיקה
                  </button>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {rows.length === 0 && <p style={{ color: BRAND.greenMuted }}>עדיין לא הוגדרו שאלונים.</p>}
    </div>
  )
}
