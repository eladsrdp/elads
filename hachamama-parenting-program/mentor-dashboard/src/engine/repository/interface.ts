// ממשק אחיד לשכבת ה-DB — מימושים: Local (in-memory, לפיתוח/בדיקות) ו-Supabase (ענן).
// שמות השדות ב-snake_case כדי למפות ישירות לעמודות ה-Postgres.

export type ParticipantStatus = 'active' | 'completed' | 'paused'

export interface ParticipantRow {
  id: string
  full_name: string
  phone: string
  signup_source_ref: string | null
  signup_at: string
  day1_date: string
  status: ParticipantStatus
  assigned_mentor_id: string | null
  /** אזור-זמן IANA של הנרשמת (למשל America/New_York). calendar_date ו-day1_date הם תאריכים מקומיים באזור הזה. */
  timezone: string
  /** גרסת התוכן שהמשתתפת מקבלת (content_versions). הודעות נשלפות רק מהגרסה הזו. */
  content_version_id: string
}

export interface ContentDayRow {
  day_number: number
  title: string | null
}

export type MediaType = 'image' | 'video' | 'audio' | 'document'

export interface MessageRow {
  id: string
  content_day_number: number
  send_offset_time: string
  order_in_day: number
  body_text: string
  media_url: string | null
  media_type: MediaType | null
  content_version_id: string
}

export interface DailyTriggerRow {
  id: string
  participant_id: string
  calendar_date: string
  content_day_number: number
  trigger_sent_at: string | null
  clicked_at: string | null
  /** כמה פעמים נלחץ הכפתור (clicked_at = הלחיצה הראשונה). מיגרציה 0012. */
  click_count: number
}

export type DeliveryStatus = 'pending' | 'sent'

export interface MessageDeliveryRow {
  id: string
  participant_id: string
  message_id: string
  daily_trigger_id: string
  scheduled_for: string
  status: DeliveryStatus
  sent_at: string | null
}

export interface SessionWindowRow {
  participant_id: string
  opened_at: string
  expires_at: string
}

export interface VideoSubmissionRow {
  id: string
  participant_id: string
  video_url: string
  submitted_at: string
}

export interface GoalMessageRow {
  id: string
  participant_id: string
  questionnaire_number: number
  goal_answer: string
  scheduled_for: string
  sent_at: string | null
}

export type LiveQuestionSource = 'weekly' | 'standalone'

export interface LiveQuestionRow {
  id: string
  participant_id: string
  question: string
  source: LiveQuestionSource
  week_number: number | null
  is_answered: boolean
  created_at: string
}

export type MentorNotificationKind = 'questionnaire_filled' | 'inactive_4_days'

/** פרטי קשר של מנחה להתראות. האימייל נקרא מ-auth.users (אין עמודה ב-mentors). */
export interface MentorContact {
  name: string
  phone: string | null
  email: string | null
}

export interface ParticipantFileRow {
  id: string
  participant_id: string
  questionnaire_number: number
  week_number: number
  storage_path: string
  original_name: string | null
  size_bytes: number
  uploaded_at: string
}

export interface QuestionnaireResponseRow {
  id: string
  participant_id: string
  questionnaire_number: number
  week_number: number
  answers: Record<string, unknown> | null
  submitted_at: string
}

export interface AppDB {
  ping(): Promise<void>

  // questionnaires (מיגרציה 0012) — מיפוי שאלון→שבוע, מילוי שאלון פר-נרשמת, שאלות ללייב.
  /** השבוע שמוגדר לשאלון בטבלת questionnaires, או undefined אם השאלון לא רשום. */
  getQuestionnaireWeek(questionnaireNumber: number): Promise<number | undefined>
  /** ה-URL של השאלון שמוגדר לשבוע (משמש להחלפת {{שאלון}} בהודעות), או undefined אם אין. */
  getQuestionnaireUrlForWeek(weekNumber: number): Promise<string | undefined>
  /** אידמפוטנטי לפי (participant, questionnaire) — מילוי חוזר מעדכן את התשובות. */
  upsertQuestionnaireResponse(input: {
    participantId: string
    questionnaireNumber: number
    weekNumber: number
    answers: Record<string, unknown> | null
  }): Promise<QuestionnaireResponseRow>
  createLiveQuestion(input: {
    participantId: string
    question: string
    source: LiveQuestionSource
    weekNumber: number | null
  }): Promise<LiveQuestionRow>
  incrementDailyTriggerClicks(id: string): Promise<void>
  getMentorContact(userId: string): Promise<MentorContact | null>
  /** תובע אירוע התראה. true = נתבע עכשיו (לשלוח), false = כבר נשלח בעבר. */
  recordMentorNotification(input: { participantId: string; kind: MentorNotificationKind; refKey: string }): Promise<boolean>
  /** משחרר תביעה אחרי שליחה שנכשלה, כדי שניסיון הבא ישלח. */
  releaseMentorNotification(input: { participantId: string; kind: MentorNotificationKind; refKey: string }): Promise<void>
  createParticipantFile(input: {
    participantId: string
    questionnaireNumber: number
    weekNumber: number
    storagePath: string
    originalName: string | null
    sizeBytes: number
  }): Promise<ParticipantFileRow>
  deleteParticipantFile(id: string): Promise<void>

  // participants
  createParticipant(input: {
    fullName: string
    phone: string
    signupSourceRef: string | null
    signupAt: string
    day1Date: string
    timezone?: string
    contentVersionId?: string
  }): Promise<ParticipantRow>
  getParticipant(id: string): Promise<ParticipantRow | undefined>
  findParticipantByPhone(phone: string): Promise<ParticipantRow | undefined>
  getActiveParticipants(): Promise<ParticipantRow[]>
  getAllParticipants(): Promise<ParticipantRow[]>
  markParticipantCompleted(id: string): Promise<void>
  createVideoSubmission(input: { participantId: string; videoUrl: string }): Promise<VideoSubmissionRow>

  // goal messages (Plan C — הודעת מעקב מותאמת לתשובת "יעד" בשאלון). נשלחות ע"י drip.ts,
  // לא cron נפרד — getDueGoalMessages מחזיר לפי scheduled_for<=now בלבד; בדיקת חלון-session
  // פתוח נעשית ב-drip.ts עצמו (כמו ל-message_deliveries).
  createGoalMessage(input: {
    participantId: string
    questionnaireNumber: number
    goalAnswer: string
    scheduledFor: string
  }): Promise<GoalMessageRow>
  getDueGoalMessages(now: string): Promise<GoalMessageRow[]>
  markGoalMessageSent(id: string, sentAt: string): Promise<void>

  // content
  createContentDay(input: { dayNumber: number; title: string | null }): Promise<ContentDayRow>
  getContentDay(dayNumber: number): Promise<ContentDayRow | undefined>
  getMaxContentDayNumber(): Promise<number>
  createMessage(input: {
    contentDayNumber: number
    sendOffsetTime: string
    orderInDay: number
    bodyText: string
    mediaUrl: string | null
    mediaType: MediaType | null
    contentVersionId?: string
  }): Promise<MessageRow>
  getMessage(id: string): Promise<MessageRow | undefined>
  /** בלי contentVersionId — כל הגרסאות (תאימות לאחור); delivery-sync תמיד מעביר את הגרסה של המשתתפת. */
  getMessagesForContentDay(dayNumber: number, contentVersionId?: string): Promise<MessageRow[]>

  // daily triggers
  createDailyTrigger(input: {
    participantId: string
    calendarDate: string
    contentDayNumber: number
  }): Promise<DailyTriggerRow>
  findDailyTrigger(participantId: string, calendarDate: string): Promise<DailyTriggerRow | undefined>
  getDailyTrigger(id: string): Promise<DailyTriggerRow | undefined>
  getUnsentDailyTriggers(calendarDate: string): Promise<DailyTriggerRow[]>
  getDailyTriggersForDate(calendarDate: string): Promise<DailyTriggerRow[]>
  markDailyTriggerSent(id: string, sentAt: string): Promise<void>
  markDailyTriggerClicked(id: string, clickedAt: string): Promise<void>

  // message deliveries
  createMessageDelivery(input: {
    participantId: string
    messageId: string
    dailyTriggerId: string
    scheduledFor: string
  }): Promise<MessageDeliveryRow>
  // כל ה-deliveries של trigger, בכל status/זמן — ל-syncDeliveriesForTrigger, כדי לדעת
  // אילו message_id כבר קיימים לפני שיוצרים delivery להודעות חדשות שהתווספו מאוחר.
  getDeliveriesForTrigger(dailyTriggerId: string): Promise<MessageDeliveryRow[]>
  getPendingDeliveriesForTrigger(dailyTriggerId: string, upTo: string): Promise<MessageDeliveryRow[]>
  getDuePendingDeliveriesWithClickedTrigger(now: string): Promise<MessageDeliveryRow[]>
  markDeliverySent(id: string, sentAt: string): Promise<void>

  // session windows (אילוץ טכני גלובלי — לא קשור לאיזה יום שוחרר, ראו design doc)
  openOrExtendSessionWindow(participantId: string, expiresAt: string): Promise<void>
  isSessionWindowOpen(participantId: string, now: string): Promise<boolean>
}
