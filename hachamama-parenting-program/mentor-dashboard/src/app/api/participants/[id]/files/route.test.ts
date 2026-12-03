import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: vi.fn() }))
vi.mock('@/engine/app-context', () => ({ getDb: vi.fn(), getPrivateFileStorage: vi.fn() }))

import { POST } from './route'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getDb, getPrivateFileStorage } from '@/engine/app-context'

const ID = '60fdef82-e419-4a44-9aa6-97716e8cfd93'
const ctx = { params: Promise.resolve({ id: ID }) }

function req(file: File, week = '2') {
  const form = new FormData()
  form.set('week', week)
  form.set('file', file)
  return new Request('http://x/api', { method: 'POST', body: form })
}
const pdf = () => new File([new TextEncoder().encode('%PDF-1.4\nbody')], 'a.pdf', { type: 'application/pdf' })

describe('POST /api/participants/[id]/files', () => {
  const upload = vi.fn(async () => {})
  const createParticipantFile = vi.fn(async () => ({ id: 'f1' }))
  function session(user: unknown, visible: unknown) {
    vi.mocked(createSupabaseServerClient).mockResolvedValue({
      auth: { getUser: async () => ({ data: { user } }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: visible }) }) }) }),
    } as never)
  }
  beforeEach(() => {
    upload.mockClear()
    createParticipantFile.mockClear()
    vi.mocked(getPrivateFileStorage).mockReturnValue({ upload, remove: vi.fn(), createSignedUrl: vi.fn() } as never)
    vi.mocked(getDb).mockResolvedValue({ createParticipantFile } as never)
  })

  it('401 בלי התחברות', async () => {
    session(null, null)
    expect((await POST(req(pdf()), ctx)).status).toBe(401)
  })
  it('403 כשהנרשמת לא נראית למשתמשת (לא מנחה)', async () => {
    session({ id: 'u' }, null)
    expect((await POST(req(pdf()), ctx)).status).toBe(403)
    expect(upload).not.toHaveBeenCalled()
  })
  it('415 לקובץ שאינו PDF', async () => {
    session({ id: 'u' }, { id: ID })
    expect((await POST(req(new File(['hello'], 'a.pdf')), ctx)).status).toBe(415)
  })
  it('400 לשבוע לא תקין', async () => {
    session({ id: 'u' }, { id: ID })
    expect((await POST(req(pdf(), '0'), ctx)).status).toBe(400)
  })
  it('201 ושומר בנתיב אקראי תחת הנרשמת', async () => {
    session({ id: 'u' }, { id: ID })
    const res = await POST(req(pdf()), ctx)
    expect(res.status).toBe(201)
    const path = (upload.mock.calls[0] as unknown as [string])[0]
    expect(path).toMatch(new RegExp(`^${ID}/[0-9a-f-]{36}\.pdf$`))
    expect(createParticipantFile).toHaveBeenCalledWith(expect.objectContaining({ participantId: ID, weekNumber: 2 }))
  })
})
