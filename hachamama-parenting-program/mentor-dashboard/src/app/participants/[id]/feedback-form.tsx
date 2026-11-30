// "נתתי משוב" — סימון V לשבוע הנוכחי + באיזה אופן ניתן המשוב + תוכן חופשי.
// כתיבה ישירות ל-Supabase מהדפדפן (RLS מגביל למנחות) — כמו שאר מסכי המנחות.
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { createSupabaseMentorDataSource, type FeedbackMethod } from '@/lib/mentor-data-source'
import type { FeedbackItem } from '@/lib/mentor-view'
import { BRAND, buttonPrimaryStyle, buttonSecondaryStyle } from '@/lib/brand'

const METHOD_LABELS: Record<FeedbackMethod, string> = {
  phone: 'שיחת טלפון',
  voice: 'הודעה קולית',
  text: 'הודעה כתובה',
}

const MAX_NOTES_LENGTH = 4000

const inputStyle = {
  padding: '6px 10px',
  border: `1px solid ${BRAND.greenMuted}`,
  borderRadius: 8,
  fontSize: 14,
} as const

export function FeedbackForm({
  participantId,
  weekNumber,
  initial,
  mentorUserId,
}: {
  participantId: string
  weekNumber: number
  initial: FeedbackItem | null
  mentorUserId: string | null
}) {
  const router = useRouter()
  const [method, setMethod] = useState<FeedbackMethod>(initial?.method ?? 'phone')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [given, setGiven] = useState(initial !== null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const dataSource = createSupabaseMentorDataSource(createSupabaseBrowserClient())

  async function handleSave() {
    setBusy(true)
    setMessage(null)
    try {
      await dataSource.saveFeedback({
        participantId,
        weekNumber,
        method,
        notes: notes.trim() ? notes.trim() : null,
        givenBy: mentorUserId,
      })
      setGiven(true)
      setMessage('נשמר ✅')
      router.refresh()
    } catch {
      // SECURITY: לא מציגים את השגיאה המקורית (עלולה לחשוף שמות טבלאות/מבנה DB).
      setMessage('השמירה נכשלה — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  async function handleClear() {
    setBusy(true)
    setMessage(null)
    try {
      await dataSource.deleteFeedback(participantId, weekNumber)
      setGiven(false)
      setNotes('')
      setMessage('הסימון בוטל')
      router.refresh()
    } catch {
      setMessage('הביטול נכשל — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section style={{ margin: '16px 0', padding: 12, border: `1px solid ${BRAND.border}`, borderRadius: 10, background: BRAND.white }}>
      <h2 style={{ marginTop: 0, fontSize: 18, color: BRAND.greenDark }}>
        משוב מנחה — שבוע {weekNumber} {given ? '✅ ניתן' : ''}
      </h2>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <label htmlFor="feedback-method" style={{ color: BRAND.greenDark, fontSize: 14 }}>
          אופן המשוב
        </label>
        <select id="feedback-method" style={inputStyle} value={method} onChange={(e) => setMethod(e.target.value as FeedbackMethod)}>
          {(Object.keys(METHOD_LABELS) as FeedbackMethod[]).map((m) => (
            <option key={m} value={m}>
              {METHOD_LABELS[m]}
            </option>
          ))}
        </select>
      </div>
      <textarea
        style={{ ...inputStyle, width: '100%', minHeight: 80, boxSizing: 'border-box' }}
        placeholder="תוכן המשוב (אופציונלי)"
        value={notes}
        maxLength={MAX_NOTES_LENGTH}
        onChange={(e) => setNotes(e.target.value)}
        aria-label="תוכן המשוב"
      />
      <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
        <button style={buttonPrimaryStyle} onClick={handleSave} disabled={busy}>
          {given ? 'עדכון משוב' : 'נתתי משוב'}
        </button>
        {given && (
          <button style={buttonSecondaryStyle} onClick={handleClear} disabled={busy}>
            ביטול סימון
          </button>
        )}
        {message && <span style={{ color: BRAND.greenMuted, fontSize: 14 }}>{message}</span>}
      </div>
    </section>
  )
}

export { METHOD_LABELS }
