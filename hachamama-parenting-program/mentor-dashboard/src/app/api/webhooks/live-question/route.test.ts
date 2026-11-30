import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('@/engine/app-context', () => ({ getDb: vi.fn() }))
vi.mock('@/engine/env', () => ({ engineEnv: { MAKE_WEBHOOK_SECRET: 'test-secret' } }))

import { getDb } from '@/engine/app-context'
import { POST } from './route'

function makeRequest(body: unknown, authHeader?: string): Request {
  return new Request('http://localhost/api/webhooks/live-question', {
    method: 'POST',
    headers: authHeader ? { authorization: authHeader } : {},
    body: JSON.stringify(body),
  })
}

const participant = { id: 'p1', phone: '+972500000001', status: 'active' }

describe('POST /api/webhooks/live-question', () => {
  beforeEach(() => {
    vi.mocked(getDb).mockReset()
  })

  it('דוחה בלי Authorization תקין', async () => {
    expect((await POST(makeRequest({ phone: '0500000001', question: 'שאלה' }, 'Bearer wrong'))).status).toBe(401)
  })

  it('דוחה שאלה ריקה/חסרה, ושאלה ארוכה מ-2000 תווים', async () => {
    vi.mocked(getDb).mockResolvedValue({} as never)
    expect((await POST(makeRequest({ phone: '0500000001', question: '   ' }, 'Bearer test-secret'))).status).toBe(400)
    expect((await POST(makeRequest({ phone: '0500000001' }, 'Bearer test-secret'))).status).toBe(400)
    expect((await POST(makeRequest({ phone: '0500000001', question: 'א'.repeat(2001) }, 'Bearer test-secret'))).status).toBe(400)
  })

  it('מחזיר 404 לטלפון לא מוכר', async () => {
    vi.mocked(getDb).mockResolvedValue({ getActiveParticipants: async () => [participant] } as never)
    expect((await POST(makeRequest({ phone: '0509999999', question: 'שאלה' }, 'Bearer test-secret'))).status).toBe(404)
  })

  it('שומר שאלה מסוג standalone, בטלפון בפורמט מקומי', async () => {
    const createLiveQuestion = vi.fn(async () => ({ id: 'q1' }))
    vi.mocked(getDb).mockResolvedValue({ getActiveParticipants: async () => [participant], createLiveQuestion } as never)

    const res = await POST(makeRequest({ phone: '050-000-0001', question: '  איך מתמודדים עם התפרצויות?  ' }, 'Bearer test-secret'))

    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ liveQuestionId: 'q1' })
    expect(createLiveQuestion).toHaveBeenCalledWith({
      participantId: 'p1',
      question: 'איך מתמודדים עם התפרצויות?',
      source: 'standalone',
      weekNumber: null,
    })
  })
})
