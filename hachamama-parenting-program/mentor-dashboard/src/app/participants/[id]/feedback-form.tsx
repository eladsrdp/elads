// "נתתי משוב" — סימון V לשבוע שנבחר + באיזה אופן ניתן המשוב + תוכן חופשי.
// המנחה בוחרת על איזה שבוע (1 עד השבוע הנוכחי); ברירת מחדל = השבוע הנוכחי.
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
  currentWeek,
  feedbacks,
  mentorUserId,
}: {
  participantId: string
  /** השבוע הנוכחי של הנרשמת — השבוע האחרון שאפשר לבחור. */
  currentWeek: number
  /** כל המשובים שניתנו עד כה (לטעינת שבוע קיים לעריכה). */
  feedbacks: FeedbackItem[]
  mentorUserId: string | null
}) {
  const router = useRouter()
  const [items, setItems] = useState(feedbacks)
  const [weekNumber, setWeekNumber] = useState(currentWeek)
  const existing = items.find((f) => f.weekNumber === weekNumber) ?? null
  const [method, setMethod] = useState<FeedbackMethod>(existing?.method ?? 'phone')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const dataSource = createSupabaseMentorDataSource(createSupabaseBrowserClient())
  const given = existing !== null
  const weeks = Array.from({ length: currentWeek }, (_, i) => i + 1)

  function selectWeek(week: number) {
    setWeekNumber(week)
    const found = items.find((f) => f.weekNumber === week) ?? null
    setMethod(found?.method ?? 'phone')
    setNotes(found?.notes ?? '')
    setMessage(null)
  }

  async function handleSave() {
    setBusy(true)
    setMessage(null)
    const cleanNotes = notes.trim() ? notes.trim() : null
    try {
      await dataSource.saveFeedback({ participantId, weekNumber, method, notes: cleanNotes, givenBy: mentorUserId })
      setItems((prev) => [
        ...prev.filter((f) => f.weekNumber !== weekNumber),
        { weekNumber, method, notes: cleanNotes, givenAt: new Date().toISOString() },
      ])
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
      setItems((prev) => prev.filter((f) => f.weekNumber !== weekNumber))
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
        <label htmlFor="feedback-week" style={{ color: BRAND.greenDark, fontSize: 14 }}>
          שבוע
        </label>
        <select id="feedback-week" style={inputStyle} value={weekNumber} onChange={(e) => selectWeek(Number(e.target.value))}>
          {weeks.map((w) => (
            <option key={w} value={w}>
              {w === currentWeek ? `שבוע ${w} (נוכחי)` : `שבוע ${w}`}
              {items.some((f) => f.weekNumber === w) ? ' ✅' : ''}
            </option>
          ))}
        </select>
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
