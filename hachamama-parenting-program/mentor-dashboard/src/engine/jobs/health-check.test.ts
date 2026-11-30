import { describe, expect, it } from 'vitest'
import { createLocalDb } from '../repository/local-impl'
import { runHealthCheck } from './health-check'

// 2023-01-08 הוא יום ראשון. 06:45 שעון ישראל (חורף, UTC+2) = 04:45Z.
const DAY1 = '2023-01-08'
const BEFORE_SEND = new Date('2023-01-08T04:50:00Z') // 06:50 מקומי — בתוך מרווח הביטחון
const AFTER_SEND = new Date('2023-01-08T06:00:00Z') // 08:00 מקומי

async function setup(withMessage: boolean) {
  const db = createLocalDb()
  await db.createContentDay({ dayNumber: 1, title: 'יום 1' })
  if (withMessage) {
    await db.createMessage({ contentDayNumber: 1, sendOffsetTime: '08:00', orderInDay: 1, bodyText: 'שלום', mediaUrl: null, mediaType: null })
  }
  const participant = await db.createParticipant({
    fullName: 'ישראל ישראלי',
    phone: '+972500000001',
    signupSourceRef: null,
    signupAt: '2023-01-05T10:00:00.000Z',
    day1Date: DAY1,
  })
  return { db, participant }
}

describe('runHealthCheck', () => {
  it('לא מדווח לפני שעבר זמן השליחה + מרווח', async () => {
    const { db } = await setup(true)
    const result = await runHealthCheck(db, BEFORE_SEND, 60)
    expect(result).toEqual({ checked: 0, issues: [] })
  })

  it('מזהה יום בלי הודעות (תקלת 8.11) — no_content, בלי שום PII בדוח', async () => {
    const { db, participant } = await setup(false)
    const result = await runHealthCheck(db, AFTER_SEND, 60)
    expect(result.issues).toEqual([{ kind: 'no_content', participantRef: participant.id.slice(0, 8), dayNumber: 1 }])
    expect(JSON.stringify(result)).not.toContain('ישראל')
    expect(JSON.stringify(result)).not.toContain('+972')
  })

  it('מזהה יום בלי content_day בכלל', async () => {
    const db = createLocalDb()
    await db.createParticipant({ fullName: 'דנה כהן', phone: '+972500000002', signupSourceRef: null, signupAt: '2023-01-05T10:00:00.000Z', day1Date: DAY1 })
    const result = await runHealthCheck(db, AFTER_SEND, 60)
    expect(result.issues.map((i) => i.kind)).toEqual(['no_content'])
  })

  it('יש תוכן אבל אין trigger — no_trigger', async () => {
    const { db } = await setup(true)
    expect((await runHealthCheck(db, AFTER_SEND, 60)).issues.map((i) => i.kind)).toEqual(['no_trigger'])
  })

  it('trigger קיים ולא נשלח — trigger_not_sent', async () => {
    const { db, participant } = await setup(true)
    await db.createDailyTrigger({ participantId: participant.id, calendarDate: DAY1, contentDayNumber: 1 })
    expect((await runHealthCheck(db, AFTER_SEND, 60)).issues.map((i) => i.kind)).toEqual(['trigger_not_sent'])
  })

  it('trigger נשלח ולא נלחץ — תקין, בלי תקלות', async () => {
    const { db, participant } = await setup(true)
    const t = await db.createDailyTrigger({ participantId: participant.id, calendarDate: DAY1, contentDayNumber: 1 })
    await db.markDailyTriggerSent(t.id, '2023-01-08T04:46:00Z')
    expect((await runHealthCheck(db, AFTER_SEND, 60)).issues).toEqual([])
  })

  it('לחצה לפני יותר מ-15 דקות ואין deliveries — no_deliveries_after_click', async () => {
    const { db, participant } = await setup(true)
    const t = await db.createDailyTrigger({ participantId: participant.id, calendarDate: DAY1, contentDayNumber: 1 })
    await db.markDailyTriggerSent(t.id, '2023-01-08T04:46:00Z')
    await db.markDailyTriggerClicked(t.id, '2023-01-08T05:00:00Z')
    expect((await runHealthCheck(db, AFTER_SEND, 60)).issues.map((i) => i.kind)).toEqual(['no_deliveries_after_click'])
  })

  it('לחצה הרגע (בתוך המרווח) — עדיין לא תקלה', async () => {
    const { db, participant } = await setup(true)
    const t = await db.createDailyTrigger({ participantId: participant.id, calendarDate: DAY1, contentDayNumber: 1 })
    await db.markDailyTriggerSent(t.id, '2023-01-08T04:46:00Z')
    await db.markDailyTriggerClicked(t.id, '2023-01-08T05:55:00Z')
    expect((await runHealthCheck(db, AFTER_SEND, 60)).issues).toEqual([])
  })

  it('נרשמת שעדיין לא התחילה, או סיימה — לא נבדקת', async () => {
    const { db } = await setup(true)
    expect((await runHealthCheck(db, new Date('2023-01-01T10:00:00Z'), 60)).checked).toBe(0)
    expect((await runHealthCheck(db, new Date('2024-01-01T10:00:00Z'), 60)).checked).toBe(0)
  })
})
