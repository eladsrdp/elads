import { describe, expect, it, vi } from 'vitest'
import { createLocalDb } from '../repository/local-impl'
import type { MentorNotifier } from '../make/client'
import { notifyMentor, runInactivityAlerts } from './mentor-notify'

// day1 = 2023-01-01 (ראשון). NOW = 2023-01-09 10:00 מקומי = יום 9 = שבוע 2.
const NOW = new Date('2023-01-09T08:00:00Z')

function fakeNotifier() {
  const notify = vi.fn(async (_input: unknown) => {})
  return { notifier: { notify } as MentorNotifier, notify }
}

async function setup() {
  const db = createLocalDb()
  const participant = await db.createParticipant({
    fullName: 'ישראל ישראלי',
    phone: '+972500000001',
    signupSourceRef: null,
    signupAt: '2022-12-28T10:00:00.000Z',
    day1Date: '2023-01-01',
  })
  return { db, participant }
}

/** יוצר triggers לימים [from..to] (תאריכים), ומסמן לחיצה בימים שברשימה clicked. */
async function addTriggers(db: Awaited<ReturnType<typeof setup>>['db'], participantId: string, days: string[], clicked: string[] = []) {
  for (const date of days) {
    const t = await db.createDailyTrigger({ participantId, calendarDate: date, contentDayNumber: 1 })
    if (clicked.includes(date)) await db.markDailyTriggerClicked(t.id, `${date}T05:00:00Z`)
  }
}

describe('notifyMentor', () => {
  it('לא שולח כשהערוץ לא מוגדר', async () => {
    const { db, participant } = await setup()
    expect(await notifyMentor(db, null, { participant, event: 'questionnaire_filled', refKey: '1', now: NOW })).toBe(false)
  })

  it('שולח פעם אחת בלבד לאותו אירוע, עם שם הנרשמת ושבוע/יום', async () => {
    const { db, participant } = await setup()
    const { notifier, notify } = fakeNotifier()
    const input = { participant, event: 'questionnaire_filled' as const, refKey: '1', now: NOW }

    expect(await notifyMentor(db, notifier, input)).toBe(true)
    expect(await notifyMentor(db, notifier, input)).toBe(false) // כפילות נחסמת
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenCalledWith({
      event: 'questionnaire_filled',
      participantName: 'ישראל ישראלי',
      weekNumber: 2,
      dayNumber: 9,
      mentor: null, // אין מנחה מוצמדת
    })
  })

  it('אם השליחה נכשלה — משחרר את התביעה כדי שניסיון הבא ישלח', async () => {
    const { db, participant } = await setup()
    const notify = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
    const notifier = { notify } as MentorNotifier
    const input = { participant, event: 'inactive_4_days' as const, refKey: '2023-01-05', now: NOW }

    await expect(notifyMentor(db, notifier, input)).rejects.toThrow('boom')
    expect(await notifyMentor(db, notifier, input)).toBe(true)
  })
})

describe('runInactivityAlerts', () => {
  it('לא עושה כלום כשהערוץ לא מוגדר', async () => {
    const { db } = await setup()
    expect(await runInactivityAlerts(db, null, NOW)).toEqual({ checked: 0, notified: 0, enabled: false, errors: 0 })
  })

  it('מתריע על 4 ימים רצופים בלי לחיצה, ולא מתריע שוב על אותו רצף', async () => {
    const { db, participant } = await setup()
    await addTriggers(db, participant.id, ['2023-01-06', '2023-01-07', '2023-01-08', '2023-01-09'])
    const { notifier, notify } = fakeNotifier()

    expect(await runInactivityAlerts(db, notifier, NOW)).toMatchObject({ checked: 1, notified: 1, errors: 0 })
    expect(await runInactivityAlerts(db, notifier, NOW)).toMatchObject({ notified: 0 })
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify.mock.calls[0][0]).toMatchObject({ event: 'inactive_4_days', participantName: 'ישראל ישראלי' })
  })

  it('לא מתריע עם 3 ימים בלבד, או כשהייתה לחיצה באמצע הרצף', async () => {
    const { db, participant } = await setup()
    // 6.1 ו-7.1 בלי לחיצה, 8.1 לחץ, 9.1 בלי לחיצה => רצף 1
    await addTriggers(db, participant.id, ['2023-01-06', '2023-01-07', '2023-01-08', '2023-01-09'], ['2023-01-08'])
    const { notifier, notify } = fakeNotifier()

    expect(await runInactivityAlerts(db, notifier, NOW)).toMatchObject({ notified: 0 })
    expect(notify).not.toHaveBeenCalled()
  })

  it('"היום" בלי trigger עדיין לא נספר כהחמצה — הרצף נספר מאתמול', async () => {
    const { db, participant } = await setup()
    await addTriggers(db, participant.id, ['2023-01-05', '2023-01-06', '2023-01-07', '2023-01-08']) // אין trigger ל-9.1
    const { notifier } = fakeNotifier()

    expect(await runInactivityAlerts(db, notifier, NOW)).toMatchObject({ notified: 1 })
  })

  it('רצף חדש אחרי לחיצה מתריע שוב (ref_key שונה)', async () => {
    const { db, participant } = await setup()
    await addTriggers(db, participant.id, ['2023-01-02', '2023-01-03', '2023-01-04', '2023-01-05'])
    const { notifier, notify } = fakeNotifier()
    await runInactivityAlerts(db, notifier, new Date('2023-01-05T08:00:00Z'))

    await addTriggers(db, participant.id, ['2023-01-06'], ['2023-01-06']) // לחץ
    await addTriggers(db, participant.id, ['2023-01-07', '2023-01-08', '2023-01-09'])
    // רצף חדש = 7,8,9 => 3 ימים בלבד
    expect(await runInactivityAlerts(db, notifier, NOW)).toMatchObject({ notified: 0 })
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('לא כולל PII בתוצאה', async () => {
    const { db, participant } = await setup()
    await addTriggers(db, participant.id, ['2023-01-06', '2023-01-07', '2023-01-08', '2023-01-09'])
    const result = await runInactivityAlerts(db, fakeNotifier().notifier, NOW)
    expect(JSON.stringify(result)).not.toContain('ישראל')
    expect(JSON.stringify(result)).not.toContain('+972')
  })
})
