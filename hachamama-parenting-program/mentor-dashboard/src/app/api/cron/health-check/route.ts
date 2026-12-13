// Endpoint לבדיקת בריאות — מופעל ע"י cron-job.org (מומלץ כל 30 דקות), מוגן ב-CRON_SECRET.
// כשנמצאות תקלות: שולח התראה דרך Make (אם MAKE_ALERT_WEBHOOK_URL מוגדר) *וגם* מחזיר 500,
// כך ש-"Notify on failure" ב-cron-job.org הוא ערוץ התראה נוסף גם בלי Make.
import { NextResponse } from 'next/server'
import { withActivityLog } from '@/engine/logging/activity-log'
import { runHealthCheck } from '@/engine/jobs/health-check'
import { getAlertClient, getDb } from '@/engine/app-context'
import { engineEnv } from '@/engine/env'

async function handle(request: Request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${engineEnv.CRON_SECRET}`) {
    return NextResponse.json({ error: 'לא מורשה' }, { status: 401 })
  }
  const db = await getDb()
  const result = await runHealthCheck(db, new Date(), engineEnv.PROGRAM_LENGTH_DAYS)
  if (result.issues.length === 0) return NextResponse.json({ ...result, alerted: false })

  let alerted = false
  const alertClient = getAlertClient()
  if (alertClient) {
    try {
      await alertClient.sendAlert({
        text: `חממה: ${result.issues.length} תקלות בשליחה היום (מתוך ${result.checked} נרשמות שנבדקו)`,
        issues: result.issues.map((i) => ({ kind: i.kind, participantRef: i.participantRef, dayNumber: i.dayNumber })),
      })
      alerted = true
    } catch {
      // SECURITY: בלי הדפסת השגיאה — היא עלולה לכלול את כתובת ה-webhook.
    }
  }
  return NextResponse.json({ ...result, alerted }, { status: 500 })
}

export const GET = withActivityLog('cron:health-check', 'cron', handle)
export const POST = withActivityLog('cron:health-check', 'cron', handle)
