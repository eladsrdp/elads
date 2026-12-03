// טבלת מנחות עם עריכה בתוך השורה (שם, טלפון, אימייל). הסיסמה לא נערכת כאן.
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { updateMentor, type MentorRow } from './actions'
import { BRAND, buttonPrimaryStyle, buttonSecondaryStyle } from '@/lib/brand'

const inputStyle = { padding: '6px 10px', border: `1px solid ${BRAND.greenMuted}`, borderRadius: 8, fontSize: 14, width: '100%', boxSizing: 'border-box' } as const
const thStyle = { textAlign: 'right', color: BRAND.greenDark, padding: 8 } as const
const tdStyle = { padding: 8, verticalAlign: 'top' } as const

export function MentorsTable({ mentors }: { mentors: MentorRow[] }) {
  const router = useRouter()
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState({ fullName: '', phone: '', email: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function startEdit(m: MentorRow) {
    setDraft({ fullName: m.fullName, phone: m.phone, email: m.email })
    setError(null)
    setEditing(m.userId)
  }

  async function save(userId: string) {
    setBusy(true)
    setError(null)
    try {
      const result = await updateMentor(userId, draft)
      if ('error' in result) {
        setError(result.error)
        return
      }
      setEditing(null)
      router.refresh()
    } catch {
      setError('השמירה נכשלה — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  if (mentors.length === 0) return <p style={{ color: BRAND.greenMuted }}>אין מנחות.</p>

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: BRAND.paper }}>
            <th style={thStyle}>שם</th>
            <th style={thStyle}>טלפון</th>
            <th style={thStyle}>אימייל</th>
            <th style={thStyle}></th>
          </tr>
        </thead>
        <tbody>
          {mentors.map((m) => {
            const isEditing = editing === m.userId
            return (
              <tr key={m.userId} style={{ borderTop: `1px solid ${BRAND.border}` }}>
                <td style={tdStyle}>
                  {isEditing ? (
                    <input style={inputStyle} value={draft.fullName} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} aria-label="שם" />
                  ) : (
                    m.fullName
                  )}
                </td>
                <td style={tdStyle}>
                  {isEditing ? (
                    <input style={inputStyle} type="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} aria-label="טלפון" />
                  ) : m.phone ? (
                    <span dir="ltr">{m.phone}</span>
                  ) : (
                    <span style={{ color: BRAND.copper }}>חסר</span>
                  )}
                </td>
                <td style={tdStyle}>
                  {isEditing ? (
                    <input style={inputStyle} type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} aria-label="אימייל" />
                  ) : (
                    <span dir="ltr">{m.email || '—'}</span>
                  )}
                </td>
                <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                  {isEditing ? (
                    <>
                      <button style={buttonPrimaryStyle} onClick={() => save(m.userId)} disabled={busy} aria-label="שמירה">
                        ✓
                      </button>{' '}
                      <button style={buttonSecondaryStyle} onClick={() => setEditing(null)} disabled={busy} aria-label="ביטול">
                        ✕
                      </button>
                      {error && <div style={{ color: BRAND.copper, fontSize: 13, marginTop: 4 }}>{error}</div>}
                    </>
                  ) : (
                    <button style={buttonSecondaryStyle} onClick={() => startEdit(m)} aria-label="עריכה" title="עריכה">
                      ✎
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
