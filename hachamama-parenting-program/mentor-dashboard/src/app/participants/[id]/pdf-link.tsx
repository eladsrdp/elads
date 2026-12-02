'use client'
// כפתור "PDF" — מבקש מהשרת קישור חתום (60 שניות) ופותח אותו בלשונית חדשה.
import { useState } from 'react'
import { getParticipantPdfUrl } from './actions'
import { BRAND, buttonSecondaryStyle } from '@/lib/brand'

export function PdfLink({ fileId, label }: { fileId: string; label: string }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function open() {
    setError(null)
    setBusy(true)
    // פותחים את הלשונית מיד (בתוך אירוע הלחיצה) כדי שחוסם חלונות קופצים לא יחסום אחרי ה-await.
    const win = window.open('about:blank', '_blank')
    try {
      const result = await getParticipantPdfUrl(fileId)
      if ('error' in result) {
        win?.close()
        setError(result.error)
        return
      }
      if (win) {
        win.opener = null
        win.location.href = result.url
      }
    } catch {
      win?.close()
      setError('הפתיחה נכשלה — נסי שוב')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span>
      <button style={buttonSecondaryStyle} onClick={open} disabled={busy}>
        {busy ? 'פותח…' : label}
      </button>
      {error && <span style={{ color: BRAND.copper, marginInlineStart: 8 }}>{error}</span>}
    </span>
  )
}
