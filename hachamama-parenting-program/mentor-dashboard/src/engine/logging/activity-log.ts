// לוג פעילות (נכנס/יוצא/cron). רישום best-effort: כשל ברישום לעולם לא מפיל בקשה.
// SECURITY: נרשמת מטא-דאטה בלבד — בלי גוף בקשה, בלי headers, בלי query string, ובשגיאות ממסכים טלפונים/אימיילים.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type LogDirection = 'inbound' | 'outbound' | 'cron'

export interface ActivityLogEntry {
  direction: LogDirection
  source: string
  method?: string
  path?: string
  statusCode?: number
  ok: boolean
  durationMs?: number
  error?: string
  /** רק מספרים/ערכים קצרים (למשל ספירות מריצת cron). */
  meta?: Record<string, number | boolean | string>
}

export const LOG_RETENTION_DAYS = 30

/** מסך מספרי טלפון (7+ ספרות) ואימיילים, ומקצר. */
export function sanitizeLogText(text: string, max = 300): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '***@***')
    .replace(/\+?\d[\d\s-]{5,}\d/g, '***')
    .slice(0, max)
}

let client: SupabaseClient | null | undefined
function getClient(): SupabaseClient | null {
  if (client === undefined) {
    const url = process.env.SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_KEY
    client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null
  }
  return client
}

export async function logActivity(entry: ActivityLogEntry): Promise<void> {
  try {
    const supabase = getClient()
    if (!supabase) return
    await supabase.from('activity_logs').insert({
      direction: entry.direction,
      source: entry.source,
      method: entry.method ?? null,
      path: entry.path ?? null,
      status_code: entry.statusCode ?? null,
      ok: entry.ok,
      duration_ms: entry.durationMs ?? null,
      error: entry.error ? sanitizeLogText(entry.error) : null,
      meta: entry.meta ?? null,
    })
  } catch {
    // best-effort בכוונה
  }
}

/** מחיקת לוגים ישנים (שמירה 30 יום). */
export async function pruneActivityLogs(now: Date = new Date()): Promise<void> {
  try {
    const supabase = getClient()
    if (!supabase) return
    const cutoff = new Date(now.getTime() - LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString()
    await supabase.from('activity_logs').delete().lt('created_at', cutoff)
  } catch {
    // best-effort
  }
}

function numericMeta(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'number' && Object.keys(out).length < 12) out[k] = v
  }
  return Object.keys(out).length ? out : undefined
}

/** עוטף Route Handler: רושם סטטוס, משך ושגיאה. שגיאה שנזרקה נרשמת וחוזרת הלאה. */
export function withActivityLog<A extends unknown[]>(
  source: string,
  direction: 'inbound' | 'cron',
  handler: (request: Request, ...rest: A) => Promise<Response>,
): (request: Request, ...rest: A) => Promise<Response> {
  return async (request, ...rest) => {
    const started = Date.now()
    const base = { direction, source, method: request.method, path: new URL(request.url).pathname }
    try {
      const res = await handler(request, ...rest)
      let meta: Record<string, number> | undefined
      let error: string | undefined
      if (direction === 'cron' || !res.ok) {
        const body: unknown = await res.clone().json().catch(() => undefined)
        if (direction === 'cron') meta = numericMeta(body)
        if (!res.ok && body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string') {
          error = (body as { error: string }).error
        }
      }
      await logActivity({ ...base, statusCode: res.status, ok: res.ok, durationMs: Date.now() - started, error, meta })
      return res
    } catch (e) {
      await logActivity({
        ...base,
        statusCode: 500,
        ok: false,
        durationMs: Date.now() - started,
        error: e instanceof Error ? e.message : 'unknown error',
      })
      throw e
    }
  }
}
