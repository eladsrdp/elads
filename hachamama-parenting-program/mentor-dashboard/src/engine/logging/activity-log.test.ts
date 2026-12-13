import { describe, expect, it } from 'vitest'
import { sanitizeLogText, withActivityLog } from './activity-log'

describe('sanitizeLogText', () => {
  it('masks phone numbers and emails and truncates', () => {
    expect(sanitizeLogText('failed for +972501234567 and a@b.com')).toBe('failed for *** and ***@***')
    expect(sanitizeLogText('x'.repeat(500)).length).toBe(300)
  })
})

describe('withActivityLog', () => {
  it('returns the handler response unchanged (no Supabase configured = no-op logging)', async () => {
    const handler = withActivityLog('webhook:test', 'inbound', async () => new Response('{"error":"x"}', { status: 401 }))
    const res = await handler(new Request('http://localhost/api/x?secret=1'))
    expect(res.status).toBe(401)
    expect(await res.text()).toBe('{"error":"x"}')
  })

  it('rethrows handler errors', async () => {
    const handler = withActivityLog('webhook:test', 'inbound', async () => {
      throw new Error('boom')
    })
    await expect(handler(new Request('http://localhost/api/x'))).rejects.toThrow('boom')
  })
})
