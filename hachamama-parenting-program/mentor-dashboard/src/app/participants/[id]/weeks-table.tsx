// טבלת שבועות בדף הנרשמת: לכל שבוע — הפעילות, קובץ ה-PDF והמשוב (עם עריכה בתוך השורה).
// כתיבת משוב ישירות ל-Supabase מהדפדפן (RLS מגביל למנחות) — כמו שאר מסכי המנחות.
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { createSupabaseMentorDataSource, type FeedbackMethod } from '@/lib/mentor-data-source'
import type { FeedbackItem, WeekRowItem } from '@/lib/mentor-view'
import { formatDateIL } from '@/lib/program-day'
import { BRAND, buttonPrimaryStyle, buttonSecondaryStyle } from '@/lib/brand'
import { PdfLink } from './pdf-link'
import { deleteParticipantFile } from './actions'

const METHOD_LABELS: Record<FeedbackMethod, string> = { phone: 'שיחת טלפון', voice: 'הודעה קולית', text: 'הודעה כתובה' }
const MAX_NOTES_LENGTH = 4000
const MAX_PDF_BYTES = 4 * 1024 * 1024

const inputStyle = { padding: '6px 10px', border: `1px solid ${BRAND.greenMuted}`, borderRadius: 8, fontSize: 14 } as const
const thStyle = { textAlign: 'right', color: BRAND.greenDark, padding: 8 } as const
const tdStyle = { padding: 8, verticalAlign: 'top' } as const

export function WeeksTable({
  participantId,
  weeks,
  mentorUserId,
}: {
  participantId: string
  weeks: WeekRowItem[]
  mentorUserId: string | null
}) {
  const router = useRouter()
  const [feedbacks, setFeedbacks] = useState<Record<number, FeedbackItem | null>>(
    Object.fromEntries(weeks.map((w) => [w.weekNumber, w.feedback])),
  )
  const [editing, setEditing] = useState<number | null>(null)
  const [method, setMethod] = useState<FeedbackMethod>('phone')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [fileBusy, setFileBusy] = useState<number | string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [fileError, setFileError] = useState<{ week: number; text: string } | null>(null)
  const dataSource = createSupabaseMentorDataSource(createSupabaseBrowserClient())

  function startEdit(week: number) {
    const existing = feedbacks[week]
    setMethod(existing?.method ?? 'phone')
    setNotes(existing?.notes ?? '')
    setMessage(null)
    setEditing(week)
  }

  async function save(week: number) {
    setBusy(true)
    setMessage(null)
    const cleanNotes = notes.trim() ? notes.trim() : null
    try {
      await dataSource.saveFeedback({ participantId, weekNumber: week, method, notes: cleanNotes, givenBy: mentorUserId })
      setFeedbacks((prev) => ({ ...prev, [week]: { weekNumber: week, method, notes: cleanNotes, givenAt: new Date().toISOString() } }))
      setEditing(null)
      router.refresh()
    } catch {
      // SECURITY: לא מציגים את השגיאה המקורית (עלולה לחשוף שמות טבלאות/מבנה DB).
      setMessage('השמירה נכשלה — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  async function clear(week: number) {
    setBusy(true)
    setMessage(null)
    try {
      await dataSource.deleteFeedback(participantId, week)
      setFeedbacks((prev) => ({ ...prev, [week]: null }))
      setEditing(null)
      router.refresh()
    } catch {
      setMessage('הביטול נכשל — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  async function upload(week: number, file: File | undefined) {
    if (!file) return
    setFileError(null)
    if (file.size > MAX_PDF_BYTES) {
      setFileError({ week, text: 'הקובץ גדול מדי (עד 4MB)' })
      return
    }
    setFileBusy(week)
    try {
      const body = new FormData()
      body.set('week', String(week))
      body.set('file', file)
      const res = await fetch(`/api/participants/${participantId}/files`, { method: 'POST', body })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        setFileError({ week, text: data.error ?? 'ההעלאה נכשלה — נסי שוב' })
        return
      }
      router.refresh()
    } catch {
      setFileError({ week, text: 'ההעלאה נכשלה — נסי שוב' })
    } finally {
      setFileBusy(null)
    }
  }

  async function removeFile(week: number, fileId: string) {
    setFileError(null)
    setFileBusy(fileId)
    try {
      const result = await deleteParticipantFile(fileId)
      if ('error' in result) {
        setFileError({ week, text: result.error })
        return
      }
      setConfirmDelete(null)
      router.refresh()
    } catch {
      setFileError({ week, text: 'המחיקה נכשלה — נסי שוב' })
    } finally {
      setFileBusy(null)
    }
  }

  if (weeks.length === 0) return <p style={{ color: BRAND.greenMuted }}>התוכנית עוד לא התחילה.</p>

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: BRAND.paper }}>
            <th style={thStyle}>שבוע</th>
            <th style={thStyle}>פעילות</th>
            <th style={thStyle}>קובץ PDF</th>
            <th style={thStyle}>משוב</th>
          </tr>
        </thead>
        <tbody>
          {[...weeks].reverse().map((w) => {
            const fb = feedbacks[w.weekNumber]
            const isEditing = editing === w.weekNumber
            return (
              <tr key={w.weekNumber} style={{ borderTop: `1px solid ${BRAND.border}`, background: w.isCurrent ? BRAND.paper : undefined }}>
                <td style={{ ...tdStyle, fontWeight: 600, color: BRAND.greenDark, whiteSpace: 'nowrap' }}>
                  שבוע {w.weekNumber}
                  {w.isCurrent ? ' (נוכחי)' : ''}
                </td>
                <td style={tdStyle}>
                  <div>הודעות: {w.messagesSent}/{w.messagesTotal}</div>
                  <div>שאלון: {w.questionnaireFilled ? '✅ מולא' : '❌ לא מולא'}</div>
                  {w.videoCount > 0 && <div>סרטונים: {w.videoCount}</div>}
                </td>
                <td style={tdStyle}>
                  {w.files.length === 0 && <span style={{ color: BRAND.greenMuted }}>—</span>}
                  {w.files.map((f) => (
                    <div key={f.id} style={{ marginBottom: 4 }}>
                      <PdfLink fileId={f.id} label={`📄 שאלון ${f.questionnaireNumber}`} />
                      <span style={{ color: BRAND.greenMuted, fontSize: 12 }}> {formatDateIL(f.uploadedAt)} </span>
                      {confirmDelete === f.id ? (
                        <span>
                          <button style={buttonPrimaryStyle} onClick={() => removeFile(w.weekNumber, f.id)} disabled={fileBusy !== null}>
                            למחוק?
                          </button>{' '}
                          <button style={buttonSecondaryStyle} onClick={() => setConfirmDelete(null)} disabled={fileBusy !== null}>
                            ביטול
                          </button>
                        </span>
                      ) : (
                        <button
                          style={buttonSecondaryStyle}
                          onClick={() => setConfirmDelete(f.id)}
                          disabled={fileBusy !== null}
                          aria-label="מחיקת קובץ"
                          title="מחיקת קובץ"
                        >
                          🗑
                        </button>
                      )}
                    </div>
                  ))}
                  <label style={{ ...buttonSecondaryStyle, display: 'inline-block', cursor: fileBusy === null ? 'pointer' : 'default' }}>
                    {fileBusy === w.weekNumber ? 'מעלה…' : '＋ העלאת PDF'}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      hidden
                      disabled={fileBusy !== null}
                      onChange={(e) => {
                        const input = e.target
                        void upload(w.weekNumber, input.files?.[0]).finally(() => {
                          input.value = ''
                        })
                      }}
                    />
                  </label>
                  {fileError?.week === w.weekNumber && <div style={{ color: BRAND.copper, fontSize: 13, marginTop: 4 }}>{fileError.text}</div>}
                </td>
                <td style={{ ...tdStyle, minWidth: 220 }}>
                  {isEditing ? (
                    <div>
                      <select style={inputStyle} value={method} onChange={(e) => setMethod(e.target.value as FeedbackMethod)} aria-label="אופן המשוב">
                        {(Object.keys(METHOD_LABELS) as FeedbackMethod[]).map((m) => (
                          <option key={m} value={m}>
                            {METHOD_LABELS[m]}
                          </option>
                        ))}
                      </select>
                      <textarea
                        style={{ ...inputStyle, width: '100%', minHeight: 70, boxSizing: 'border-box', marginTop: 6 }}
                        placeholder="תוכן המשוב (אופציונלי)"
                        value={notes}
                        maxLength={MAX_NOTES_LENGTH}
                        onChange={(e) => setNotes(e.target.value)}
                        aria-label="תוכן המשוב"
                      />
                      <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                        <button style={buttonPrimaryStyle} onClick={() => save(w.weekNumber)} disabled={busy}>
                          {fb ? 'עדכון' : 'נתתי משוב'}
                        </button>
                        {fb && (
                          <button style={buttonSecondaryStyle} onClick={() => clear(w.weekNumber)} disabled={busy}>
                            ביטול סימון
                          </button>
                        )}
                        <button style={buttonSecondaryStyle} onClick={() => setEditing(null)} disabled={busy}>
                          סגירה
                        </button>
                      </div>
                      {message && <div style={{ color: BRAND.copper, fontSize: 13, marginTop: 4 }}>{message}</div>}
                    </div>
                  ) : (
                    <div>
                      {fb ? (
                        <>
                          <div>
                            ✅ {METHOD_LABELS[fb.method]} · {formatDateIL(fb.givenAt)}
                          </div>
                          {fb.notes && <div style={{ color: BRAND.greenMuted, whiteSpace: 'pre-wrap' }}>{fb.notes}</div>}
                        </>
                      ) : (
                        <span>❌ לא ניתן</span>
                      )}
                      <button
                        style={{ ...buttonSecondaryStyle, marginTop: 4 }}
                        onClick={() => startEdit(w.weekNumber)}
                        aria-label={fb ? 'עריכת משוב' : 'הוספת משוב'}
                        title={fb ? 'עריכת משוב' : 'הוספת משוב'}
                      >
                        ✎
                      </button>
                    </div>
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
