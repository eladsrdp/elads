import { describe, expect, it } from 'vitest'
import type { MentorDataSource } from './mentor-data-source'
import { buildDashboardSummary, buildParticipantDetail, buildParticipantList, canDeleteParticipant, sortParticipantsByAttention } from './mentor-view'

function fakeDataSource(overrides: Partial<MentorDataSource> = {}): MentorDataSource {
  return {
    listParticipants: async () => [],
    getTriggersSince: async () => [],
    getDeliveryCountsByParticipant: async () => [],
    getVideoSubmissionCountsByParticipant: async () => [],
    getParticipant: async () => null,
    getDeliveriesForParticipant: async () => [],
    getVideoSubmissionsForParticipant: async () => [],
    listMentors: async () => [],
    createParticipant: async () => {
      throw new Error('not implemented in this fake')
    },
    updateParticipant: async () => {},
    deleteParticipant: async () => {},
    getParticipantHistoryCounts: async () => ({ triggers: 0, deliveries: 0, videoSubmissions: 0 }),
    getQuestionnaireWeeks: async () => [],
    getFeedbackWeeks: async () => [],
    getQuestionnaireResponsesForParticipant: async () => [],
    getFeedbackForParticipant: async () => [],
    getFilesForParticipant: async () => [],
    saveFeedback: async () => {},
    deleteFeedback: async () => {},
    ...overrides,
  }
}

describe('buildParticipantList', () => {
  it('מחשב יום-תוכנית נכון ומסמן מי לחץ היום לפי daily_triggers', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        {
          id: 'p1',
          full_name: 'דנה כהן',
          phone: '+972500000001',
          status: 'active',
          day1_date: '2026-08-02',
          assigned_mentor_id: null,
          timezone: 'Asia/Jerusalem',
          content_version_id: 'v1',
        },
        {
          id: 'p2',
          full_name: 'אבי לוי',
          phone: '+972500000002',
          status: 'active',
          day1_date: '2026-08-02',
          assigned_mentor_id: null,
          timezone: 'Asia/Jerusalem',
          content_version_id: 'v1',
        },
      ],
      getTriggersSince: async () => [{ participant_id: 'p1', calendar_date: '2026-08-16', clicked_at: '2026-08-16T06:00:00Z', content_day_number: 15, click_count: 1 }],
    })

    const result = await buildParticipantList(dataSource, new Date('2026-08-16T10:00:00Z'))

    expect(result).toEqual([
      {
        id: 'p1',
        fullName: 'דנה כהן',
        phone: '+972500000001',
        status: 'active',
        programDay: 15,
        clickedToday: true,
        missedStreak: 0,
        videoCount: 0,
        deliveriesSent: 0,
        deliveriesTotal: 0,
        assignedMentorId: null,
        timezone: 'Asia/Jerusalem',
        contentVersionId: 'v1',
        day1Date: '2026-08-02',
        assignedMentorName: null,
        weekNumber: 3,
        questionnaireDone: false,
        feedbackGiven: false,
        feedbackMethod: null,
        feedbackGivenAt: null,
        positionLabel: 'שבוע 3 · יום ראשון (1/7)',
        inactive: false,
        clicksThisWeek: 1,
      },
      {
        id: 'p2',
        fullName: 'אבי לוי',
        phone: '+972500000002',
        status: 'active',
        programDay: 15,
        clickedToday: false,
        missedStreak: 0,
        videoCount: 0,
        deliveriesSent: 0,
        deliveriesTotal: 0,
        assignedMentorId: null,
        timezone: 'Asia/Jerusalem',
        contentVersionId: 'v1',
        day1Date: '2026-08-02',
        assignedMentorName: null,
        weekNumber: 3,
        questionnaireDone: false,
        feedbackGiven: false,
        feedbackMethod: null,
        feedbackGivenAt: null,
        positionLabel: 'שבוע 3 · יום ראשון (1/7)',
        inactive: false,
        clicksThisWeek: 0,
      },
    ])
  })

  it('מעקב שבועי: שאלון/משוב נספרים רק לשבוע הנוכחי, ולחיצות מצטברות רק מימי השבוע', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        { id: 'p1', full_name: 'דנה כהן', phone: '+972500000001', status: 'active', day1_date: '2026-08-02', assigned_mentor_id: null, timezone: 'Asia/Jerusalem', content_version_id: 'v1' },
      ],
      // היום 2026-08-16 = יום 15 = שבוע 3 (ימים 15-21).
      getTriggersSince: async () => [
        { participant_id: 'p1', calendar_date: '2026-08-15', clicked_at: '2026-08-15T05:00:00Z', content_day_number: 14, click_count: 5 }, // שבוע 2 — לא נספר
        { participant_id: 'p1', calendar_date: '2026-08-16', clicked_at: '2026-08-16T05:00:00Z', content_day_number: 15, click_count: 2 },
      ],
      getQuestionnaireWeeks: async () => [
        { participant_id: 'p1', week_number: 2 }, // שבוע קודם — לא נחשב
      ],
      getFeedbackWeeks: async () => [{ participant_id: 'p1', week_number: 3, method: 'voice' as const, given_at: '2026-08-16T08:00:00Z' }],
    })

    const [item] = await buildParticipantList(dataSource, new Date('2026-08-16T10:00:00Z'))

    expect(item.weekNumber).toBe(3)
    expect(item.clicksThisWeek).toBe(2)
    expect(item.questionnaireDone).toBe(false)
    expect(item.feedbackGiven).toBe(true)
    expect(item.feedbackMethod).toBe('voice')
    expect(item.positionLabel).toBe('שבוע 3 · יום ראשון (1/7)')
  })

  it('inactive דולק מ-4 ימים בלי לחיצה', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        { id: 'p1', full_name: 'דנה כהן', phone: '+972500000001', status: 'active', day1_date: '2026-08-02', assigned_mentor_id: null, timezone: 'Asia/Jerusalem', content_version_id: 'v1' },
      ],
      getTriggersSince: async () => [
        { participant_id: 'p1', calendar_date: '2026-08-13', clicked_at: null, content_day_number: 12, click_count: 0 },
        { participant_id: 'p1', calendar_date: '2026-08-14', clicked_at: null, content_day_number: 13, click_count: 0 },
        { participant_id: 'p1', calendar_date: '2026-08-15', clicked_at: null, content_day_number: 14, click_count: 0 },
        { participant_id: 'p1', calendar_date: '2026-08-16', clicked_at: null, content_day_number: 15, click_count: 0 },
      ],
    })
    const [item] = await buildParticipantList(dataSource, new Date('2026-08-16T10:00:00Z'))
    expect(item.missedStreak).toBe(4)
    expect(item.inactive).toBe(true)
  })

  it('נרשמת שעוד לא התחילה (יום < 1) — שבוע 0, בלי מעקב', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        { id: 'p1', full_name: 'דנה כהן', phone: '+972500000001', status: 'active', day1_date: '2026-09-06', assigned_mentor_id: null, timezone: 'Asia/Jerusalem', content_version_id: 'v1' },
      ],
      getQuestionnaireWeeks: async () => [{ participant_id: 'p1', week_number: 0 }],
    })

    const [item] = await buildParticipantList(dataSource, new Date('2026-08-16T10:00:00Z'))

    expect(item.weekNumber).toBe(0)
    expect(item.questionnaireDone).toBe(false)
    expect(item.clicksThisWeek).toBe(0)
  })

  it('מנוי בלי daily_trigger היום מסומן כלא-לחץ, לא זורק שגיאה', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        {
          id: 'p1',
          full_name: 'דנה כהן',
          phone: '+972500000001',
          status: 'active',
          day1_date: '2026-08-02',
          assigned_mentor_id: null,
          timezone: 'Asia/Jerusalem',
          content_version_id: 'v1',
        },
      ],
      getTriggersSince: async () => [],
    })

    const result = await buildParticipantList(dataSource, new Date('2026-08-16T10:00:00Z'))

    expect(result[0].clickedToday).toBe(false)
  })

  it('סופר סרטונים ומשלוחים לכל נרשם בנפרד', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        {
          id: 'p1',
          full_name: 'דנה כהן',
          phone: '+972500000001',
          status: 'active',
          day1_date: '2026-08-02',
          assigned_mentor_id: null,
          timezone: 'Asia/Jerusalem',
          content_version_id: 'v1',
        },
      ],
      getVideoSubmissionCountsByParticipant: async () => [{ participant_id: 'p1' }, { participant_id: 'p1' }],
      getDeliveryCountsByParticipant: async () => [
        { participant_id: 'p1', status: 'sent' },
        { participant_id: 'p1', status: 'sent' },
        { participant_id: 'p1', status: 'pending' },
      ],
    })

    const result = await buildParticipantList(dataSource, new Date('2026-08-16T10:00:00Z'))

    expect(result[0].videoCount).toBe(2)
    expect(result[0].deliveriesSent).toBe(2)
    expect(result[0].deliveriesTotal).toBe(3)
  })

  it('משתמש במנחה מוצמדת מ-listMentors לשם התצוגה', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        {
          id: 'p1',
          full_name: 'דנה כהן',
          phone: '+972500000001',
          status: 'active',
          day1_date: '2026-08-02',
          assigned_mentor_id: 'm1',
          timezone: 'Asia/Jerusalem',
          content_version_id: 'v1',
        },
      ],
      listMentors: async () => [{ user_id: 'm1', full_name: 'רוני מנחה' }],
    })

    const result = await buildParticipantList(dataSource, new Date('2026-08-16T10:00:00Z'))

    expect(result[0].assignedMentorName).toBe('רוני מנחה')
  })
})

describe('sortParticipantsByAttention', () => {
  const base = {
    phone: '',
    programDay: 1,
    clickedToday: false,
    videoCount: 0,
    deliveriesSent: 0,
    deliveriesTotal: 0,
    assignedMentorId: null,
    timezone: 'Asia/Jerusalem',
    contentVersionId: 'v1',
    assignedMentorName: null,
    weekNumber: 1,
    questionnaireDone: false,
    feedbackGiven: false,
    feedbackMethod: null,
    feedbackGivenAt: null,
    positionLabel: '',
    inactive: false,
    clicksThisWeek: 0,
  }

  it('רצף גבוה יותר קודם', () => {
    const items = [
      { ...base, id: 'a', fullName: 'א', status: 'active', missedStreak: 1 },
      { ...base, id: 'b', fullName: 'ב', status: 'active', missedStreak: 3 },
    ]
    expect(sortParticipantsByAttention(items).map((p) => p.id)).toEqual(['b', 'a'])
  })

  it('מי שהרצף לא רלוונטי לו (null) שוקע לתחתית', () => {
    const items = [
      { ...base, id: 'a', fullName: 'א', status: 'paused', missedStreak: null },
      { ...base, id: 'b', fullName: 'ב', status: 'active', missedStreak: 0 },
    ]
    expect(sortParticipantsByAttention(items).map((p) => p.id)).toEqual(['b', 'a'])
  })

  it('רצף שווה — מיון אלפביתי לפי שם', () => {
    const items = [
      { ...base, id: 'a', fullName: 'תמר', status: 'active', missedStreak: 0 },
      { ...base, id: 'b', fullName: 'אבי', status: 'active', missedStreak: 0 },
    ]
    expect(sortParticipantsByAttention(items).map((p) => p.id)).toEqual(['b', 'a'])
  })
})

describe('buildParticipantDetail', () => {
  it('מחזיר null כשהמנוי לא קיים', async () => {
    const dataSource = fakeDataSource({ getParticipant: async () => null })
    expect(await buildParticipantDetail(dataSource, 'missing')).toBeNull()
  })

  it('מחזיר פרטי מנוי + היסטוריית הודעות, ממוינת לפי scheduled_for וקטומה ל-60 תווים', async () => {
    const longBody = 'א'.repeat(80)
    const dataSource = fakeDataSource({
      getParticipant: async () => ({
        id: 'p1',
        full_name: 'דנה כהן',
        phone: '+972500000001',
        status: 'active',
        day1_date: '2026-08-02',
        assigned_mentor_id: 'm1',
        timezone: 'Asia/Jerusalem',
        content_version_id: 'v1',
      }),
      getDeliveriesForParticipant: async () => [
        {
          message_id: 'm2',
          status: 'pending',
          sent_at: null,
          scheduled_for: '2026-08-16T13:45:00Z',
          content_day_number: 15,
          send_offset_time: '13:45',
          body_text: 'קצר',
        },
        {
          message_id: 'm1',
          status: 'sent',
          sent_at: '2026-08-16T06:50:00Z',
          scheduled_for: '2026-08-16T06:50:00Z',
          content_day_number: 15,
          send_offset_time: '06:50',
          body_text: longBody,
        },
      ],
      getVideoSubmissionsForParticipant: async () => [
        { id: 'v1', video_url: 'https://example.com/v1.mp4', submitted_at: '2026-08-16T09:00:00Z' },
      ],
    })

    const result = await buildParticipantDetail(dataSource, 'p1')

    expect(result?.fullName).toBe('דנה כהן')
    expect(result?.assignedMentorId).toBe('m1')
    expect(result?.deliveries.map((d) => d.messageId)).toEqual(['m1', 'm2'])
    expect(result?.deliveries[0].bodyPreview).toBe(`${longBody.slice(0, 60)}…`)
    expect(result?.deliveries[1].bodyPreview).toBe('קצר')
    expect(result?.videoSubmissions).toEqual([
      { id: 'v1', videoUrl: 'https://example.com/v1.mp4', submittedAt: '2026-08-16T09:00:00Z' },
    ])
  })
})

describe('canDeleteParticipant', () => {
  it('מאפשר מחיקה כשאין שום היסטוריה', () => {
    expect(canDeleteParticipant({ triggers: 0, deliveries: 0, videoSubmissions: 0 })).toBe(true)
  })

  it('חוסם מחיקה אם יש ולו רשומת היסטוריה אחת, מכל סוג', () => {
    expect(canDeleteParticipant({ triggers: 1, deliveries: 0, videoSubmissions: 0 })).toBe(false)
    expect(canDeleteParticipant({ triggers: 0, deliveries: 1, videoSubmissions: 0 })).toBe(false)
    expect(canDeleteParticipant({ triggers: 0, deliveries: 0, videoSubmissions: 1 })).toBe(false)
  })
})

describe('buildParticipantList — אזורי זמן', () => {
  it('"היום" ויום-התוכנית פר-משתתפת: ב-2026-08-16T23:30Z בישראל כבר 17.8, בניו יורק עדיין 16.8', async () => {
    const dataSource = fakeDataSource({
      listParticipants: async () => [
        { id: 'il', full_name: 'ישראלית', phone: '+972500000001', status: 'active', day1_date: '2026-08-02', assigned_mentor_id: null, timezone: 'Asia/Jerusalem', content_version_id: 'v1' },
        { id: 'ny', full_name: 'אמריקאית', phone: '+13475550100', status: 'active', day1_date: '2026-08-02', assigned_mentor_id: null, timezone: 'America/New_York', content_version_id: 'v1' },
      ],
      getTriggersSince: async () => [
        { participant_id: 'il', calendar_date: '2026-08-16', clicked_at: '2026-08-16T05:00:00Z', content_day_number: 16, click_count: 1 },
        { participant_id: 'ny', calendar_date: '2026-08-16', clicked_at: '2026-08-16T12:00:00Z', content_day_number: 15, click_count: 1 },
      ],
    })

    const result = await buildParticipantList(dataSource, new Date('2026-08-16T23:30:00Z'))
    const il = result.find((r) => r.id === 'il')!
    const ny = result.find((r) => r.id === 'ny')!

    expect(il.programDay).toBe(16) // 17.8 → יום 16
    expect(ny.programDay).toBe(15) // 16.8 → יום 15
    expect(il.clickedToday).toBe(false) // אין עדיין trigger של 17.8
    expect(ny.clickedToday).toBe(true)
    expect(ny.timezone).toBe('America/New_York')
  })

  it('שבוע עם קובץ PDF נחשב כשאלון שמולא גם בלי שורת תשובות', async () => {
    const dataSource = fakeDataSource({
      getParticipant: async () => ({
        id: 'p1', full_name: 'דנה', phone: '+972500000001', status: 'active', timezone: 'Asia/Jerusalem',
        day1_date: '2026-08-02', assigned_mentor_id: null,
      }) as never,
      getFilesForParticipant: async () => [
        { id: 'f1', questionnaire_number: 1, week_number: 1, size_bytes: 10, uploaded_at: '2026-08-05T10:00:00Z' },
      ],
    })
    const result = await buildParticipantDetail(dataSource, 'p1', new Date('2026-08-20T10:00:00Z'))
    expect(result?.weeks[0].questionnaireFilled).toBe(true)
    expect(result?.weeks[1].questionnaireFilled).toBe(false)
    expect(result?.weeks[0].files).toHaveLength(1)
  })
})

describe('buildDashboardSummary', () => {
  it('counts active, completed, inactive (active only) and open live questions', () => {
    const s = buildDashboardSummary(
      [
        { status: 'active', inactive: false, day1Date: '2026-12-01' },
        { status: 'active', inactive: true, day1Date: '2026-10-01' },
        { status: 'completed', inactive: true, day1Date: '2026-01-01' },
        { status: 'paused', inactive: false, day1Date: '2026-12-20' },
      ],
      [{ isAnswered: false }, { isAnswered: true }, { isAnswered: false }],
      new Date('2026-12-13T10:00:00Z'),
    )
    expect(s).toEqual({ active: 2, completed: 1, inactive: 1, joinedLastMonth: 2, openLiveQuestions: 2 })
  })
})
