// לוג פעילות — קריאות נכנסות (webhooks) ויוצאות (Make) ורצות cron. מטא-דאטה בלבד, 30 יום אחרונים.
import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { DashboardHeader } from '@/components/dashboard-header'
import { BRAND, pageWrapperStyle } from '@/lib/brand'

const DIRECTION_LABELS: Record<string, string> = { inbound: 'נכנס', outbound: 'יוצא', cron: 'אוטומציה' }
const PAGE_SIZE = 200

interface LogRow {
  id: string
  created_at: string
  direction: string
  source: string
  status_code: number | null
  ok: boolean
  duration_ms: number | null
  error: string | null
  meta: Record<string, unknown> | null
}

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: 'Asia/Jerusalem',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso))
}

function filterLink(label: string, params: Record<string, string>, active: boolean) {
  const qs = new URLSearchParams(params).toString()
  return (
    <Link
      key={label}
      href={qs ? `/logs?${qs}` : '/logs'}
      style={{
        padding: '6px 12px',
        borderRadius: 999,
        border: `1px solid ${BRAND.border}`,
        textDecoration: 'none',
        background: active ? BRAND.greenDark : BRAND.white,
        color: active ? BRAND.white : BRAND.greenDark,
        fontSize: 14,
      }}
    >
      {label}
    </Link>
  )
}

export default async function LogsPage({ searchParams }: { searchParams: Promise<{ direction?: string; errors?: string }> }) {
  const sp = await searchParams
  const direction = sp.direction && sp.direction in DIRECTION_LABELS ? sp.direction : ''
  const onlyErrors = sp.errors === '1'

  const supabase = await createSupabaseServerClient()
  let query = supabase
    .from('activity_logs')
    .select('id, created_at, direction, source, status_code, ok, duration_ms, error, meta')
    .order('created_at', { ascending: false })
    .limit(PAGE_SIZE)
  if (direction) query = query.eq('direction', direction)
  if (onlyErrors) query = query.eq('ok', false)
  const { data, error } = await query
  const rows = (data ?? []) as LogRow[]

  const keep = (extra: Record<string, string>) => ({ ...(direction ? { direction } : {}), ...(onlyErrors ? { errors: '1' } : {}), ...extra })

  return (
    <>
      <DashboardHeader active="logs" />
      <main style={pageWrapperStyle}>
        <h1>לוגים</h1>
        <p style={{ color: BRAND.greenMuted }}>
          {PAGE_SIZE} הרשומות האחרונות, נשמרות 30 יום. מוצגת מטא-דאטה בלבד (בלי תוכן הודעות ובלי טלפונים).
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          {filterLink('הכל', onlyErrors ? { errors: '1' } : {}, direction === '')}
          {Object.entries(DIRECTION_LABELS).map(([d, label]) => filterLink(label, { direction: d, ...(onlyErrors ? { errors: '1' } : {}) }, direction === d))}
          <span style={{ width: 12 }} />
          {filterLink('רק שגיאות', onlyErrors ? (direction ? { direction } : {}) : keep({ errors: '1' }), onlyErrors)}
        </div>
        {error ? (
          <p style={{ color: '#B3261E' }}>לא ניתן לטעון לוגים (ייתכן שהמיגרציה 0015 עוד לא הורצה).</p>
        ) : rows.length === 0 ? (
          <p>אין רשומות.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', background: BRAND.white, fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: 'start', borderBottom: `1px solid ${BRAND.border}` }}>
                  {['זמן', 'סוג', 'מקור', 'סטטוס', 'משך', 'פרטים'].map((h) => (
                    <th key={h} style={{ padding: 8, textAlign: 'start' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} style={{ borderBottom: `1px solid ${BRAND.border}` }}>
                    <td style={{ padding: 8, whiteSpace: 'nowrap' }}>{formatTime(r.created_at)}</td>
                    <td style={{ padding: 8 }}>{DIRECTION_LABELS[r.direction] ?? r.direction}</td>
                    <td style={{ padding: 8, direction: 'ltr', textAlign: 'end' }}>{r.source}</td>
                    <td style={{ padding: 8, color: r.ok ? BRAND.greenDark : '#B3261E', fontWeight: 600 }}>
                      {r.ok ? '✓' : '✗'} {r.status_code ?? ''}
                    </td>
                    <td style={{ padding: 8, whiteSpace: 'nowrap' }}>{r.duration_ms != null ? `${r.duration_ms}ms` : ''}</td>
                    <td style={{ padding: 8, color: r.ok ? BRAND.greenMuted : '#B3261E' }}>
                      {r.error ?? (r.meta ? Object.entries(r.meta).map(([k, v]) => `${k}: ${String(v)}`).join(' · ') : '')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  )
}
