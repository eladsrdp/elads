// hachamama-parenting-program/mentor-dashboard/src/engine/storage/private-file-storage.ts
// אחסון קבצים אישיים (PDF של תשובות שאלון) בבאקט *פרטי*. אין URL ציבורי — הקריאה רק דרך
// קישור חתום קצר-מועד שנוצר בשרת אחרי שנבדק שהמבקש הוא מנחה.
// SECURITY: serviceKey חייב להגיע מ-env var (SUPABASE_SERVICE_ROLE_KEY) ולא להיות מוטבע בקוד.
import { createClient } from '@supabase/supabase-js'

export const PARTICIPANT_FILES_BUCKET = 'participant-files'

export interface PrivateFileStorage {
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>
  createSignedUrl(path: string, expiresInSeconds: number): Promise<string>
  remove(path: string): Promise<void>
}

export function createSupabasePrivateFileStorage(supabaseUrl: string, serviceKey: string): PrivateFileStorage {
  const supabase = createClient(supabaseUrl, serviceKey)
  return {
    async upload(path, bytes, contentType) {
      const { error } = await supabase.storage.from(PARTICIPANT_FILES_BUCKET).upload(path, bytes, { contentType, upsert: false })
      if (error) throw error
    },
    async remove(path) {
      const { error } = await supabase.storage.from(PARTICIPANT_FILES_BUCKET).remove([path])
      if (error) throw error
    },
    async createSignedUrl(path, expiresInSeconds) {
      const { data, error } = await supabase.storage.from(PARTICIPANT_FILES_BUCKET).createSignedUrl(path, expiresInSeconds)
      if (error || !data) throw error ?? new Error('createSignedUrl returned no data')
      return data.signedUrl
    },
  }
}

export interface FakePrivateFileStorage extends PrivateFileStorage {
  uploaded: Array<{ path: string; contentType: string; bytes: Uint8Array }>
}

export function createFakePrivateFileStorage(): FakePrivateFileStorage {
  const uploaded: FakePrivateFileStorage['uploaded'] = []
  return {
    uploaded,
    async upload(path, bytes, contentType) {
      uploaded.push({ path, contentType, bytes })
    },
    async remove() {},
    async createSignedUrl(path) {
      return `https://fake-storage.test/signed/${path}`
    },
  }
}
