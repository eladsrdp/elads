import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('@/engine/app-context', () => ({ getDb: vi.fn(), getPrivateFileStorage: vi.fn(), getMentorNotifier: vi.fn() }))
vi.mock('@/engine/env', () => ({ engineEnv: { MAKE_WEBHOOK_SECRET: 'test-secret' } }))

import { getDb, getMentorNotifier, getPrivateFileStorage } from '@/engine/app-context'
import { POST } from './route'

const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\n%fake test content')
const participant = { id: 'p1', phone: '+972500000001', status: 'active', timezone: 'Asia/Jerusalem', day1_date: '2023-01-08' }

function makeRequest(fields: Record<string, string | Blob | undefined>, authHeader = 'Bearer test-secret'): Request {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue
    if (typeof v === 'string') form.append(k, v)
    else form.append(k, v, 'תשובות.pdf')
  }
  return new Request('http://localhost/api/webhooks/participant-pdf', { method: 'POST', headers: { authorization: authHeader }, body: form })
}

const pdfFile = () => new Blob([PDF_BYTES], { type: 'application/pdf' })

describe('POST /api/webhooks/participant-pdf', () => {
  const upload = vi.fn(async () => {})
  const createParticipantFile = vi.fn(async () => ({ id: 'f1' }))
  const notify = vi.fn(async () => {})

  beforeEach(() => {
    upload.mockClear()
    createParticipantFile.mockClear()
    notify.mockClear()
    vi.mocked(getMentorNotifier).mockReturnValue({ notify } as never)
    vi.mocked(getPrivateFileStorage).mockReturnValue({ upload, createSignedUrl: vi.fn() } as never)
    vi.mocked(getDb).mockResolvedValue({
      getActiveParticipants: async () => [participant],
      getQuestionnaireWeek: async () => 4,
      createParticipantFile,
      recordMentorNotification: async () => true,
      releaseMentorNotification: async () => {},
      getMentorContact: async () => null,
    } as never)
  })

  it('דוחה בלי Authorization תקין', async () => {
    const res = await POST(makeRequest({ phone: '0500000001', questionnaireNumber: '1', file: pdfFile() }, 'Bearer wrong'))
    expect(res.status).toBe(401)
    expect(upload).not.toHaveBeenCalled()
  })

  it('דוחה גוף חסר (בלי קובץ / בלי מספר שאלון)', async () => {
    expect((await POST(makeRequest({ phone: '0500000001', questionnaireNumber: '1' }))).status).toBe(400)
    expect((await POST(makeRequest({ phone: '0500000001', file: pdfFile() }))).status).toBe(400)
  })

  it('דוחה קובץ שאינו PDF לפי magic bytes, גם אם הסיומת/סוג נראים תקינים', async () => {
    const fake = new Blob(['<html>not a pdf</html>'], { type: 'application/pdf' })
    const res = await POST(makeRequest({ phone: '0500000001', questionnaireNumber: '1', file: fake }))
    expect(res.status).toBe(415)
    expect(upload).not.toHaveBeenCalled()
  })

  it('דוחה קובץ גדול מדי', async () => {
    const big = new Blob([PDF_BYTES, new Uint8Array(4 * 1024 * 1024)], { type: 'application/pdf' })
    const res = await POST(makeRequest({ phone: '0500000001', questionnaireNumber: '1', file: big }))
    expect(res.status).toBe(413)
    expect(upload).not.toHaveBeenCalled()
  })

  it('מחזיר 404 כשהטלפון לא נמצא', async () => {
    const res = await POST(makeRequest({ phone: '0509999999', questionnaireNumber: '1', file: pdfFile() }))
    expect(res.status).toBe(404)
    expect(upload).not.toHaveBeenCalled()
  })

  it('שומר בנתיב אקראי בבאקט הפרטי ורושם שורה עם השבוע מטבלת השאלונים', async () => {
    const res = await POST(makeRequest({ phone: '050-000-0001', questionnaireNumber: '2', file: pdfFile() }))
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ fileId: 'f1', weekNumber: 4 })

    const [path, , contentType] = upload.mock.calls[0] as unknown as [string, Uint8Array, string]
    expect(path).toMatch(/^p1\/[0-9a-f-]{36}\.pdf$/) // שם המקור (עברית) לא בנתיב
    expect(contentType).toBe('application/pdf')
    expect(createParticipantFile).toHaveBeenCalledWith(
      expect.objectContaining({ participantId: 'p1', questionnaireNumber: 2, weekNumber: 4, storagePath: path, originalName: 'תשובות.pdf' }),
    )
  })

  it('שולח חיווי למנחה כשהגיע קובץ התשובות (מילוי שאלון)', async () => {
    const res = await POST(makeRequest({ phone: '0500000001', questionnaireNumber: '2', file: pdfFile() }))
    expect(res.status).toBe(201)
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ event: 'questionnaire_filled', questionnaireNumber: 2, questionnaireWeek: 4 }))
  })

  it('כישלון בשליחת החיווי לא מכשיל את ההעלאה', async () => {
    notify.mockRejectedValueOnce(new Error('boom'))
    const res = await POST(makeRequest({ phone: '0500000001', questionnaireNumber: '2', file: pdfFile() }))
    expect(res.status).toBe(201)
  })
})
