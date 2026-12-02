// חיווט יחיד, טעון פעם אחת, ל-db/makeClient/videoStorage שה-Route Handlers/Server
// Actions משתמשים בהם — מקביל למה ש-server/api/index.ts עשה בעצמו קודם.
import { createDb } from './repository/db'
import { createMakeClient, createAlertClient, createMentorNotifier } from './make/client'
import type { AlertClient, MentorNotifier } from './make/client'
import { createSupabaseVideoStorage, createFakeVideoStorage } from './storage/video-storage'
import type { VideoStorage } from './storage/video-storage'
import { createSupabasePrivateFileStorage, createFakePrivateFileStorage } from './storage/private-file-storage'
import type { PrivateFileStorage } from './storage/private-file-storage'
import { engineEnv } from './env'
import type { AppDB } from './repository/interface'
import type { MakeClient } from './make/client'

let dbPromise: Promise<AppDB> | null = null
export function getDb(): Promise<AppDB> {
  if (!dbPromise) dbPromise = createDb(engineEnv.SUPABASE_URL, engineEnv.SUPABASE_SERVICE_KEY)
  return dbPromise
}

let makeClientInstance: MakeClient | null = null
export function getMakeClient(): MakeClient {
  if (!makeClientInstance) makeClientInstance = createMakeClient(engineEnv.MAKE_WEBHOOK_URL ?? '')
  return makeClientInstance
}

// null אם MAKE_ALERT_WEBHOOK_URL לא מוגדר — ה-health-check עדיין רץ ומחזיר סטטוס 500 ל-cron-job.org.
let alertClientInstance: AlertClient | null | undefined
export function getAlertClient(): AlertClient | null {
  if (alertClientInstance === undefined) {
    alertClientInstance = engineEnv.MAKE_ALERT_WEBHOOK_URL ? createAlertClient(engineEnv.MAKE_ALERT_WEBHOOK_URL) : null
  }
  return alertClientInstance
}

// התראות למנחה נשלחות לאותו webhook של שליחת ההודעות (MAKE_WEBHOOK_URL), עם kind='mentor_notification'.
// ב-Make מסננים (filter) לפי kind: morning_trigger / session_message → וואטסאפ, mentor_notification → מייל/וואטסאפ למנחה.
// null אם MAKE_WEBHOOK_URL לא מוגדר.
let mentorNotifierInstance: MentorNotifier | null | undefined
export function getMentorNotifier(): MentorNotifier | null {
  if (mentorNotifierInstance === undefined) {
    mentorNotifierInstance = engineEnv.MAKE_WEBHOOK_URL ? createMentorNotifier(engineEnv.MAKE_WEBHOOK_URL) : null
  }
  return mentorNotifierInstance
}

let privateFileStorageInstance: PrivateFileStorage | null = null
export function getPrivateFileStorage(): PrivateFileStorage {
  if (!privateFileStorageInstance) {
    privateFileStorageInstance =
      engineEnv.SUPABASE_URL && engineEnv.SUPABASE_SERVICE_KEY
        ? createSupabasePrivateFileStorage(engineEnv.SUPABASE_URL, engineEnv.SUPABASE_SERVICE_KEY)
        : createFakePrivateFileStorage()
  }
  return privateFileStorageInstance
}

let videoStorageInstance: VideoStorage | null = null
export function getVideoStorage(): VideoStorage {
  if (!videoStorageInstance) {
    videoStorageInstance =
      engineEnv.SUPABASE_URL && engineEnv.SUPABASE_SERVICE_KEY
        ? createSupabaseVideoStorage(engineEnv.SUPABASE_URL, engineEnv.SUPABASE_SERVICE_KEY)
        : createFakeVideoStorage()
  }
  return videoStorageInstance
}
