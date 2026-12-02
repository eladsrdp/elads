// Cron יומי (בוקר) — התראה למנחה על נרשמת שלא לחצה 4 ימים רצופים. מוגן ב-CRON_SECRET.
// מומלץ ב-cron-job.org פעם ביום בשעה 09:00 (שעון ישראל). כפילויות נמנעות ע"י mentor_notifications.
import { NextResponse } from 'next/server'
import { runInactivityAlerts } from '@/engine/jobs/mentor-notify'
import { getDb, getMentorNotifier } from '@/engine/app-context'
import { engineEnv } from '@/engine/env'

async function handle(request: Request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${engineEnv.CRON_SECRET}`) {
    return NextResponse.json({ error: 'לא מורשה' }, { status: 401 })
  }
  const db = await getDb()
  const result = await runInactivityAlerts(db, getMentorNotifier(), new Date())
  // errors>0 => 500 כדי ש-"Notify on failure" ב-cron-job.org יתריע גם כשהשליחה ל-Make נכשלה.
  return NextResponse.json(result, { status: result.errors > 0 ? 500 : 200 })
}

export const GET = handle
export const POST = handle
