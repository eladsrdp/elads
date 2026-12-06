// מימוש Local של AppDB — in-memory, לפיתוח/בדיקות בלי Supabase אמיתי.
import { randomUUID } from 'node:crypto'
import type {
  AppDB,
  ContentDayRow,
  DailyTriggerRow,
  GoalMessageRow,
  LiveQuestionRow,
  ParticipantFileRow,
  MessageDeliveryRow,
  MessageRow,
  ParticipantRow,
  QuestionnaireResponseRow,
  SessionWindowRow,
  VideoSubmissionRow,
} from './interface'

// גרסת התוכן הראשונה — מקבילה ל"גרסה 1" שנוצרת במיגרציה 0011.
export const DEFAULT_CONTENT_VERSION_ID = 'default-content-version'

export function createLocalDb(opts: { questionnaireUrlsByWeek?: Record<number, string> } = {}): AppDB {
  const participants = new Map<string, ParticipantRow>()
  const contentDays = new Map<number, ContentDayRow>()
  const messages = new Map<string, MessageRow>()
  const dailyTriggers = new Map<string, DailyTriggerRow>()
  const messageDeliveries = new Map<string, MessageDeliveryRow>()
  const sessionWindows = new Map<string, SessionWindowRow>()
  const videoSubmissions = new Map<string, VideoSubmissionRow>()
  const goalMessages = new Map<string, GoalMessageRow>()
  const questionnaireWeeks = new Map<number, number>()
  const questionnaireResponses = new Map<string, QuestionnaireResponseRow>()
  const liveQuestions = new Map<string, LiveQuestionRow>()
  const participantFiles = new Map<string, ParticipantFileRow>()
  const mentorNotifications = new Set<string>()

  return {
    async ping() {},

    async getQuestionnaireWeek(questionnaireNumber) {
      return questionnaireWeeks.get(questionnaireNumber)
    },

    async getQuestionnaireUrlForWeek(weekNumber) {
      return opts.questionnaireUrlsByWeek?.[weekNumber]
    },

    async upsertQuestionnaireResponse(input) {
      const existing = [...questionnaireResponses.values()].find(
        (r) => r.participant_id === input.participantId && r.questionnaire_number === input.questionnaireNumber,
      )
      const row: QuestionnaireResponseRow = {
        id: existing?.id ?? randomUUID(),
        participant_id: input.participantId,
        questionnaire_number: input.questionnaireNumber,
        week_number: input.weekNumber,
        answers: input.answers,
        submitted_at: new Date().toISOString(),
      }
      questionnaireResponses.set(row.id, row)
      return row
    },

    async getMentorContact() {
      return null
    },

    async recordMentorNotification(input) {
      const key = [input.participantId, input.kind, input.refKey].join('|')
      if (mentorNotifications.has(key)) return false
      mentorNotifications.add(key)
      return true
    },

    async releaseMentorNotification(input) {
      mentorNotifications.delete([input.participantId, input.kind, input.refKey].join('|'))
    },

    async createParticipantFile(input) {
      const row: ParticipantFileRow = {
        id: randomUUID(),
        participant_id: input.participantId,
        questionnaire_number: input.questionnaireNumber,
        week_number: input.weekNumber,
        storage_path: input.storagePath,
        original_name: input.originalName,
        size_bytes: input.sizeBytes,
        uploaded_at: new Date().toISOString(),
      }
      participantFiles.set(row.id, row)
      return row
    },

    async deleteParticipantFile(id) {
      participantFiles.delete(id)
    },

    async createLiveQuestion(input) {
      const row: LiveQuestionRow = {
        id: randomUUID(),
        participant_id: input.participantId,
        question: input.question,
        source: input.source,
        week_number: input.weekNumber,
        is_answered: false,
        created_at: new Date().toISOString(),
      }
      liveQuestions.set(row.id, row)
      return row
    },

    async incrementDailyTriggerClicks(id) {
      const row = dailyTriggers.get(id)
      if (row) dailyTriggers.set(id, { ...row, click_count: row.click_count + 1 })
    },

    async createParticipant(input) {
      const row: ParticipantRow = {
        id: randomUUID(),
        full_name: input.fullName,
        phone: input.phone,
        signup_source_ref: input.signupSourceRef,
        signup_at: input.signupAt,
        day1_date: input.day1Date,
        status: 'active',
        assigned_mentor_id: null,
        timezone: input.timezone ?? 'Asia/Jerusalem',
        content_version_id: input.contentVersionId ?? DEFAULT_CONTENT_VERSION_ID,
      }
      participants.set(row.id, row)
      return row
    },

    async getParticipant(id) {
      return participants.get(id)
    },

    async findParticipantByPhone(phone) {
      return [...participants.values()].find((p) => p.phone === phone)
    },

    async getActiveParticipants() {
      return [...participants.values()].filter((p) => p.status === 'active')
    },

    async getAllParticipants() {
      return [...participants.values()]
    },

    async markParticipantCompleted(id) {
      const row = participants.get(id)
      if (row) participants.set(id, { ...row, status: 'completed' })
    },

    async createVideoSubmission(input) {
      const row: VideoSubmissionRow = {
        id: randomUUID(),
        participant_id: input.participantId,
        video_url: input.videoUrl,
        submitted_at: new Date().toISOString(),
      }
      videoSubmissions.set(row.id, row)
      return row
    },

    async createGoalMessage(input) {
      const row: GoalMessageRow = {
        id: randomUUID(),
        participant_id: input.participantId,
        questionnaire_number: input.questionnaireNumber,
        goal_answer: input.goalAnswer,
        scheduled_for: input.scheduledFor,
        sent_at: null,
      }
      goalMessages.set(row.id, row)
      return row
    },

    async getDueGoalMessages(now) {
      return [...goalMessages.values()]
        .filter((m) => !m.sent_at && m.scheduled_for <= now)
        .sort((a, b) => (a.scheduled_for < b.scheduled_for ? -1 : a.scheduled_for > b.scheduled_for ? 1 : 0))
    },

    async markGoalMessageSent(id, sentAt) {
      const row = goalMessages.get(id)
      if (row) goalMessages.set(id, { ...row, sent_at: sentAt })
    },

    async createContentDay(input) {
      const row: ContentDayRow = { day_number: input.dayNumber, title: input.title }
      contentDays.set(row.day_number, row)
      return row
    },

    async getContentDay(dayNumber) {
      return contentDays.get(dayNumber)
    },

    async getMaxContentDayNumber() {
      const nums = [...contentDays.keys()]
      return nums.length ? Math.max(...nums) : 0
    },

    async createMessage(input) {
      const row: MessageRow = {
        id: randomUUID(),
        content_day_number: input.contentDayNumber,
        send_offset_time: input.sendOffsetTime,
        order_in_day: input.orderInDay,
        body_text: input.bodyText,
        media_url: input.mediaUrl,
        media_type: input.mediaType,
        content_version_id: input.contentVersionId ?? DEFAULT_CONTENT_VERSION_ID,
      }
      messages.set(row.id, row)
      return row
    },

    async getMessage(id) {
      return messages.get(id)
    },

    async getMessagesForContentDay(dayNumber, contentVersionId) {
      return [...messages.values()]
        .filter((m) => m.content_day_number === dayNumber)
        .filter((m) => !contentVersionId || m.content_version_id === contentVersionId)
        .sort((a, b) => a.order_in_day - b.order_in_day)
    },

    async createDailyTrigger(input) {
      const row: DailyTriggerRow = {
        id: randomUUID(),
        participant_id: input.participantId,
        calendar_date: input.calendarDate,
        content_day_number: input.contentDayNumber,
        trigger_sent_at: null,
        clicked_at: null,
        click_count: 0,
      }
      dailyTriggers.set(row.id, row)
      return row
    },

    async findDailyTrigger(participantId, calendarDate) {
      return [...dailyTriggers.values()].find(
        (t) => t.participant_id === participantId && t.calendar_date === calendarDate,
      )
    },

    async getDailyTrigger(id) {
      return dailyTriggers.get(id)
    },

    async getUnsentDailyTriggers(calendarDate) {
      return [...dailyTriggers.values()].filter((t) => t.calendar_date === calendarDate && !t.trigger_sent_at)
    },

    async getDailyTriggersForDate(calendarDate) {
      return [...dailyTriggers.values()].filter((t) => t.calendar_date === calendarDate)
    },

    async markDailyTriggerSent(id, sentAt) {
      const row = dailyTriggers.get(id)
      if (row) dailyTriggers.set(id, { ...row, trigger_sent_at: sentAt })
    },

    async markDailyTriggerClicked(id, clickedAt) {
      const row = dailyTriggers.get(id)
      if (row) dailyTriggers.set(id, { ...row, clicked_at: clickedAt })
    },

    async createMessageDelivery(input) {
      const row: MessageDeliveryRow = {
        id: randomUUID(),
        participant_id: input.participantId,
        message_id: input.messageId,
        daily_trigger_id: input.dailyTriggerId,
        scheduled_for: input.scheduledFor,
        status: 'pending',
        sent_at: null,
      }
      messageDeliveries.set(row.id, row)
      return row
    },

    async getDeliveriesForTrigger(dailyTriggerId) {
      return [...messageDeliveries.values()].filter((d) => d.daily_trigger_id === dailyTriggerId)
    },

    async getPendingDeliveriesForTrigger(dailyTriggerId, upTo) {
      // הערה: השוואת מחרוזות ISO תקינה כרונולוגית רק כי כל התאריכים באותו פורמט UTC (toISOString()).
      // מיון מפורש לפי scheduled_for — לא מסתמכים על סדר הוספה ל-Map (ראו code
      // review: ב-supabase-impl.ts PostgREST מחזיר סדר לא מוגדר בלי .order() מפורש).
      return [...messageDeliveries.values()]
        .filter((d) => d.daily_trigger_id === dailyTriggerId && d.status === 'pending' && d.scheduled_for <= upTo)
        .sort((a, b) => (a.scheduled_for < b.scheduled_for ? -1 : a.scheduled_for > b.scheduled_for ? 1 : 0))
    },

    async getDuePendingDeliveriesWithClickedTrigger(now) {
      return [...messageDeliveries.values()]
        .filter((d) => {
          if (d.status !== 'pending' || d.scheduled_for > now) return false
          const trigger = dailyTriggers.get(d.daily_trigger_id)
          return !!trigger?.clicked_at
        })
        .sort((a, b) => (a.scheduled_for < b.scheduled_for ? -1 : a.scheduled_for > b.scheduled_for ? 1 : 0))
    },

    async markDeliverySent(id, sentAt) {
      const row = messageDeliveries.get(id)
      if (row) messageDeliveries.set(id, { ...row, status: 'sent', sent_at: sentAt })
    },

    // opened_at מתאפס בכל קריאה — השורה מייצגת רק את החלון הנוכחי, לא היסטוריית-חיים.
    async openOrExtendSessionWindow(participantId, expiresAt) {
      sessionWindows.set(participantId, {
        participant_id: participantId,
        opened_at: new Date().toISOString(),
        expires_at: expiresAt,
      })
    },

    async isSessionWindowOpen(participantId, now) {
      const row = sessionWindows.get(participantId)
      return !!row && row.expires_at > now
    },
  }
}
