import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('@/engine/app-context', () => ({ getDb: vi.fn(), getMentorNotifier: vi.fn(() => null) }))
vi.mock('@/engine/env', () => ({ engineEnv: { MAKE_WEBHOOK_SECRET: 'test-secret' } }))

import { getDb } from '@/engine/app-context'
import { POST } from './route'

function makeRequest(body: unknown, authHeader?: string): Request {
  return new Request('http://localhost/api/webhooks/questionnaire-completed', {
    method: 'POST',
    headers: authHeader ? { authorization: authHeader } : {},
    body: JSON.stringify(body),
  })
}

// day1_date רחוק בעבר => שבוע נגזר גדול מ-1; הבדיקות שבודקות "נגזר" לא תלויות בערך המדויק.
const participant = { id: 'p1', phone: '+972500000001', status: 'active', timezone: 'Asia/Jerusalem', day1_date: '2023-01-08' }

describe('POST /api/webhooks/questionnaire-completed', () => {
  beforeEach(() => {
    vi.mocked(getDb).mockReset()
  })

  it('דוחה בלי Authorization תקין', async () => {
    const res = await POST(makeRequest({ phone: '0500000001', questionnaireNumber: 1 }, 'Bearer wrong'))
    expect(res.status).toBe(401)
  })

  it('דוחה גוף לא תקין (מספר שאלון חסר) וגם JSON שבור', async () => {
    vi.mocked(getDb).mockResolvedValue({} as never)
    expect((await POST(makeRequest({ phone: '0500000001' }, 'Bearer test-secret'))).status).toBe(400)
    const broken = new Request('http://localhost/x', { method: 'POST', headers: { authorization: 'Bearer test-secret' }, body: '{' })
    expect((await POST(broken)).status).toBe(400)
  })

  it('מחזיר 404 כשהטלפון לא נמצא', async () => {
    vi.mocked(getDb).mockResolvedValue({ getActiveParticipants: async () => [participant] } as never)
    const res = await POST(makeRequest({ phone: '0509999999', questionnaireNumber: 1 }, 'Bearer test-secret'))
    expect(res.status).toBe(404)
  })

  it('משתמש בשבוע מטבלת questionnaires, שומר תשובות, ויוצר שאלה ללייב מסוג weekly', async () => {
    const upsertQuestionnaireResponse = vi.fn(async () => ({}))
    const createLiveQuestion = vi.fn(async () => ({}))
    vi.mocked(getDb).mockResolvedValue({
      getActiveParticipants: async () => [participant],
      getQuestionnaireWeek: async () => 7,
      upsertQuestionnaireResponse,
      createLiveQuestion,
    } as never)

    const res = await POST(
      makeRequest(
        { phone: '0500000001', questionnaireNumber: 3, answers: { 'איך היה?': 'טוב' }, liveQuestion: 'שאלה ללייב' },
        'Bearer test-secret',
      ),
    )

    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ weekNumber: 7 })
    expect(upsertQuestionnaireResponse).toHaveBeenCalledWith({
      participantId: 'p1',
      questionnaireNumber: 3,
      weekNumber: 7,
      answers: { 'איך היה?': 'טוב' },
    })
    expect(createLiveQuestion).toHaveBeenCalledWith({ participantId: 'p1', question: 'שאלה ללייב', source: 'weekly', weekNumber: 7 })
  })

  it('שאלון שלא רשום בטבלה — השבוע נגזר מיום התוכנית (לפחות 1), ובלי liveQuestion לא נוצרת שאלה', async () => {
    const upsertQuestionnaireResponse = vi.fn(async () => ({}))
    const createLiveQuestion = vi.fn()
    vi.mocked(getDb).mockResolvedValue({
      getActiveParticipants: async () => [participant],
      getQuestionnaireWeek: async () => undefined,
      upsertQuestionnaireResponse,
      createLiveQuestion,
    } as never)

    const res = await POST(makeRequest({ phone: '0500000001', questionnaireNumber: 9 }, 'Bearer test-secret'))

    expect(res.status).toBe(201)
    const call = upsertQuestionnaireResponse.mock.calls[0] as unknown as [{ weekNumber: number; answers: unknown }]
    expect(call[0].weekNumber).toBeGreaterThanOrEqual(1)
    expect(call[0].answers).toBeNull()
    expect(createLiveQuestion).not.toHaveBeenCalled()
  })
})
