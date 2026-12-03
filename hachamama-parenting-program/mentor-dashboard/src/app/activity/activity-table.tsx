// hachamama-parenting-program/mentor-dashboard/src/app/activity/activity-table.tsx
// מסך הפעילות כטבלה (במקום כרטיסים): שורה לנרשמת — מיקום בשבוע, לחיצה היום, רצף אי-לחיצה, שאלון,
// משוב (עם בחירת שבוע ישירות בשורה), לחיצות, סרטונים, משלוחים, מנחה.
'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { createSupabaseMentorDataSource, type FeedbackMethod } from '@/lib/mentor-data-source'
import { calculateDay1Date, formatDateIL } from '@/lib/program-day'
import { sortParticipantsByAttention, type FeedbackItem, type ParticipantListItem } from '@/lib/mentor-view'
import { DEFAULT_TIMEZONE, TIMEZONE_OPTIONS } from '@/lib/timezones'
import { BRAND, buttonPrimaryStyle, buttonSecondaryStyle } from '@/lib/brand'

const METHOD_LABELS: Record<FeedbackMethod, string> = { phone: 'שיחת טלפון', voice: 'הודעה קולית', text: 'הודעה כתובה' }
const METHOD_SHORT: Record<FeedbackMethod, string> = { phone: 'טלפון', voice: 'קולית', text: 'כתובה' }
const MAX_NOTES_LENGTH = 4000

const textInputStyle = {
  padding: '6px 10px',
  border: `1px solid ${BRAND.greenMuted}`,
  borderRadius: 8,
  fontSize: 14,
} as const

const thStyle = { textAlign: 'right', color: BRAND.greenDark, padding: '8px 6px', whiteSpace: 'nowrap' } as const
const tdStyle = { padding: '6px', verticalAlign: 'top' } as const

type FeedbackPatch = { feedbackGiven: boolean; feedbackMethod: FeedbackMethod | null; feedbackGivenAt: string | null }

/** משוב בשורה: מצב השבוע הנוכחי + עיפרון שפותח בחירת שבוע, אופן ותוכן. */
function FeedbackCell({
  participant,
  mentorUserId,
  onCurrentWeekChange,
}: {
  participant: ParticipantListItem
  mentorUserId: string | null
  onCurrentWeekChange: (patch: FeedbackPatch) => void
}) {
  const currentWeek = participant.weekNumber
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<FeedbackItem[]>([])
  const [week, setWeek] = useState(currentWeek)
  const [method, setMethod] = useState<FeedbackMethod>('phone')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const dataSource = createSupabaseMentorDataSource(createSupabaseBrowserClient())

  if (currentWeek < 1) return <>—</>

  function applyWeek(nextWeek: number, list: FeedbackItem[]) {
    setWeek(nextWeek)
    const found = list.find((f) => f.weekNumber === nextWeek)
    setMethod(found?.method ?? 'phone')
    setNotes(found?.notes ?? '')
    setMessage(null)
  }

  async function openEditor() {
    setOpen(true)
    setMessage(null)
    try {
      // טוענים את המשובים הקיימים כדי שבחירת שבוע תציג את מה שכבר ניתן בו.
      const rows = await dataSource.getFeedbackForParticipant(participant.id)
      const list = rows.map((f) => ({ weekNumber: f.week_number, method: f.method, notes: f.notes, givenAt: f.given_at }))
      setItems(list)
      applyWeek(currentWeek, list)
    } catch {
      setMessage('הטעינה נכשלה — נסי שוב')
    }
  }

  async function save() {
    setBusy(true)
    setMessage(null)
    const cleanNotes = notes.trim() ? notes.trim() : null
    try {
      await dataSource.saveFeedback({ participantId: participant.id, weekNumber: week, method, notes: cleanNotes, givenBy: mentorUserId })
      const givenAt = new Date().toISOString()
      setItems((prev) => [...prev.filter((f) => f.weekNumber !== week), { weekNumber: week, method, notes: cleanNotes, givenAt }])
      if (week === currentWeek) onCurrentWeekChange({ feedbackGiven: true, feedbackMethod: method, feedbackGivenAt: givenAt })
      setMessage('נשמר ✅')
    } catch {
      // SECURITY: לא מציגים את השגיאה המקורית (עלולה לחשוף מבנה DB).
      setMessage('השמירה נכשלה — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  async function clear() {
    setBusy(true)
    setMessage(null)
    try {
      await dataSource.deleteFeedback(participant.id, week)
      setItems((prev) => prev.filter((f) => f.weekNumber !== week))
      setNotes('')
      if (week === currentWeek) onCurrentWeekChange({ feedbackGiven: false, feedbackMethod: null, feedbackGivenAt: null })
      setMessage('הסימון בוטל')
    } catch {
      setMessage('הביטול נכשל — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  const status = participant.feedbackGiven
    ? `✅ ${METHOD_SHORT[participant.feedbackMethod ?? 'text']}${participant.feedbackGivenAt ? ` · ${formatDateIL(participant.feedbackGivenAt).slice(0, 5)}` : ''}`
    : '❌'
  const weeks = Array.from({ length: currentWeek }, (_, i) => i + 1)
  const existing = items.find((f) => f.weekNumber === week)

  return (
    <div>
      <span>{status}</span>
      {!open && (
        <button
          onClick={openEditor}
          title="תן/י משוב (אפשר לבחור שבוע)"
          aria-label="עריכת משוב"
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: BRAND.greenDark }}
        >
          ✎
        </button>
      )}
      {open && (
        <div style={{ marginTop: 6, padding: 8, border: `1px solid ${BRAND.border}`, borderRadius: 8, background: BRAND.paper, minWidth: 220 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
            <select
              aria-label="שבוע"
              style={textInputStyle}
              value={week}
              onChange={(e) => applyWeek(Number(e.target.value), items)}
            >
              {weeks.map((w) => (
                <option key={w} value={w}>
                  {w === currentWeek ? `שבוע ${w} (נוכחי)` : `שבוע ${w}`}
                  {items.some((f) => f.weekNumber === w) ? ' ✅' : ''}
                </option>
              ))}
            </select>
            <select aria-label="אופן המשוב" style={textInputStyle} value={method} onChange={(e) => setMethod(e.target.value as FeedbackMethod)}>
              {(Object.keys(METHOD_LABELS) as FeedbackMethod[]).map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
          <textarea
            aria-label="תוכן המשוב"
            placeholder="תוכן המשוב (אופציונלי)"
            value={notes}
            maxLength={MAX_NOTES_LENGTH}
            onChange={(e) => setNotes(e.target.value)}
            style={{ ...textInputStyle, width: '100%', minHeight: 56, boxSizing: 'border-box' }}
          />
          <div style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <button style={buttonPrimaryStyle} onClick={save} disabled={busy}>
              {existing ? 'עדכון' : 'נתתי משוב'}
            </button>
            {existing && (
              <button style={buttonSecondaryStyle} onClick={clear} disabled={busy}>
                ביטול סימון
              </button>
            )}
            <button style={buttonSecondaryStyle} onClick={() => setOpen(false)} disabled={busy}>
              סגירה
            </button>
            {message && <span style={{ color: BRAND.greenMuted, fontSize: 13 }}>{message}</span>}
          </div>
        </div>
      )}
    </div>
  )
}

export function ActivityTable({
  initialParticipants,
  currentMentorUserId,
}: {
  initialParticipants: ParticipantListItem[]
  currentMentorUserId: string | null
}) {
  const [participants, setParticipants] = useState(initialParticipants)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newTimezone, setNewTimezone] = useState(DEFAULT_TIMEZONE)
  const [onlyMine, setOnlyMine] = useState(false)
  const dataSource = createSupabaseMentorDataSource(createSupabaseBrowserClient())

  async function handleAdd() {
    if (!newName || !newPhone) return
    const day1Date = calculateDay1Date(new Date(), newTimezone)
    const created = await dataSource.createParticipant({
      fullName: newName,
      phone: newPhone,
      day1Date,
      assignedMentorId: null,
      timezone: newTimezone,
    })
    setParticipants((prev) => [
      ...prev,
      {
        id: created.id,
        fullName: created.full_name,
        phone: created.phone,
        status: created.status,
        timezone: created.timezone,
        contentVersionId: created.content_version_id,
        programDay: 1,
        clickedToday: false,
        missedStreak: 0,
        videoCount: 0,
        deliveriesSent: 0,
        deliveriesTotal: 0,
        assignedMentorId: null,
        assignedMentorName: null,
        weekNumber: 0,
        questionnaireDone: false,
        feedbackGiven: false,
        feedbackMethod: null,
        feedbackGivenAt: null,
        positionLabel: '',
        inactive: false,
        clicksThisWeek: 0,
      },
    ])
    setNewName('')
    setNewPhone('')
    setNewTimezone(DEFAULT_TIMEZONE)
  }

  function patchParticipant(id: string, patch: FeedbackPatch) {
    setParticipants((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  const visible = participants.filter((p) => !onlyMine || p.assignedMentorId === currentMentorUserId)
  const sorted = sortParticipantsByAttention(visible)

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, margin: '16px 0', alignItems: 'center', flexWrap: 'wrap' }}>
        <input style={textInputStyle} placeholder="שם מלא" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <input style={textInputStyle} placeholder="טלפון" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
        <select style={textInputStyle} value={newTimezone} onChange={(e) => setNewTimezone(e.target.value)} aria-label="אזור זמן">
          {TIMEZONE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <button style={buttonPrimaryStyle} onClick={handleAdd}>
          + נרשם חדש
        </button>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 'auto', color: BRAND.greenDark, fontSize: 14 }}>
          <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
          רק שלי
        </label>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: BRAND.paper }}>
              <th style={thStyle}>נרשמת</th>
              <th style={thStyle}>שבוע / יום</th>
              <th style={thStyle}>לחצה היום?</th>
              <th style={thStyle}>רצף אי-לחיצה</th>
              <th style={thStyle}>שאלון</th>
              <th style={thStyle}>משוב</th>
              <th style={thStyle}>לחיצות בשבוע</th>
              <th style={thStyle}>סרטונים</th>
              <th style={thStyle}>נשלח</th>
              <th style={thStyle}>מנחה</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => {
              const streak = p.missedStreak ?? 0
              const warn = streak >= 2
              return (
                <tr key={p.id} style={{ borderTop: `1px solid ${BRAND.border}`, background: p.inactive ? '#fbf1ea' : undefined }}>
                  <td style={tdStyle}>
                    <Link href={`/participants/${p.id}`} style={{ color: BRAND.greenDark, fontWeight: 600 }}>
                      {p.fullName}
                    </Link>
                  </td>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{p.positionLabel || '—'}</td>
                  <td style={tdStyle}>{p.clickedToday ? '✅' : '❌'}</td>
                  <td style={{ ...tdStyle, color: warn ? BRAND.copper : BRAND.greenMuted, fontWeight: warn ? 700 : 400, whiteSpace: 'nowrap' }}>
                    {p.missedStreak === null ? p.status : `${p.inactive ? '⚠ ' : ''}${p.missedStreak} ימים`}
                  </td>
                  <td style={tdStyle}>{p.weekNumber > 0 ? (p.questionnaireDone ? '✅' : '❌') : '—'}</td>
                  <td style={tdStyle}>
                    <FeedbackCell
                      key={p.id}
                      participant={p}
                      mentorUserId={currentMentorUserId}
                      onCurrentWeekChange={(patch) => patchParticipant(p.id, patch)}
                    />
                  </td>
                  <td style={tdStyle}>{p.weekNumber > 0 ? p.clicksThisWeek : '—'}</td>
                  <td style={tdStyle}>{p.videoCount}</td>
                  <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                    {p.deliveriesSent}/{p.deliveriesTotal}
                  </td>
                  <td style={tdStyle}>{p.assignedMentorName ?? '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {sorted.length === 0 && <p style={{ color: BRAND.greenMuted }}>אין נרשמות להצגה.</p>}
    </div>
  )
}
