// Worker entry ל-Cloudflare: האפליקציה (OpenNext) + Cron Triggers במקום cron-job.org.
// ה-scheduled() קורא ל-route handlers של ה-crons בתוך אותו Worker (בלי HTTP החוצה), עם Bearer CRON_SECRET.
// SECURITY: ה-CRON_SECRET נקרא מ-secret של ה-Worker (env), לא מהקוד. שגיאות לא מודפסות עם פרטי נרשמות.
// הקובץ נוצר ע"י `opennextjs-cloudflare build`
import handler from './.open-next/worker.js'

interface CronEnv {
  CRON_SECRET?: string
  /** מתג בטיחות: ה-crons רצים רק כש-CRONS_ENABLED=true (כל עוד cron-job.org פעיל — לא להפעיל, אחרת הודעות כפולות). */
  CRONS_ENABLED?: string
}

// מפתח = ביטוי ה-cron כפי שהוא מוגדר ב-wrangler.jsonc (triggers.crons). חייב להיות זהה בתו-תו.
const CRON_ROUTES: Record<string, string> = {
  '*/5 * * * *': '/api/cron/drip',
  '*/15 * * * *': '/api/cron/send-triggers',
  '0 * * * *': '/api/cron/generate-daily',
  '30 6 * * *': '/api/cron/mentor-alerts',
}

export default {
  fetch: handler.fetch,

  async scheduled(controller: { cron: string }, env: CronEnv, ctx: { waitUntil(p: Promise<unknown>): void }) {
    // SECURITY: ברירת מחדל כבויה — אותו Supabase ואותו Make כמו Vercel, ריצה כפולה = הודעות כפולות לנרשמות.
    if (env.CRONS_ENABLED !== 'true') return
    const path = CRON_ROUTES[controller.cron]
    if (!path || !env.CRON_SECRET) {
      console.error('cron: no route or CRON_SECRET not set', { cron: controller.cron })
      return
    }
    const request = new Request(`https://internal.invalid${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    })
    const run = (async () => {
      const response = await handler.fetch(request, env, ctx)
      if (!response.ok) console.error('cron failed', { path, status: response.status })
    })()
    ctx.waitUntil(run)
    await run
  },
}
