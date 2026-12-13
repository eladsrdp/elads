// לוגיקה טהורה שמעצבת נתונים לתצוגה — מקבלת MentorDataSource, לא יודעת שום דבר על Supabase.
// זה מה שהופך אותה לניתנת-לבדיקה בקלות מול fake (ראו mentor-view.test.ts).
import { DateTime } from 'luxon'
import { calculateMissedStreak, calculateProgramDayNumber, calculateWeekdayName, getDateStringInZone } from './program-day'
import type { MentorDataSource } from './mentor-data-source'

const STREAK_LOOKBACK_DAYS = 30

/** מספר ימים רצופים בלי לחיצה שממנו מסמנים נרשמת כ"לא פעילה" (תג אדום + התראה למנחה). */
export const INACTIVE_ALERT_STREAK = 4

export interface ParticipantListItem {
  id: string
  fullName: string
  phone: string
  status: string
  /** יום 1 של המנויה (YYYY-MM-DD) — משמש גם כתאריך ההצטרפות. */
  day1Date?: string
  timezone: string
  contentVersionId: string
  programDay: number
  clickedToday: boolean
  missedStreak: number | null
  videoCount: number
  deliveriesSent: number
  deliveriesTotal: number
  assignedMentorId: string | null
  assignedMentorName: string | null
  /** שבוע נוכחי בתוכנית (0 = עוד לא התחילה). */
  weekNumber: number
  /** מילאה את השאלון של השבוע הנוכחי. */
  questionnaireDone: boolean
  /** המנחה סימנה "נתתי משוב" לשבוע הנוכחי. */
  feedbackGiven: boolean
  /** שיטת המשוב של השבוע הנוכחי (null = לא ניתן). */
  feedbackMethod: 'phone' | 'voice' | 'text' | null
  /** מתי ניתן המשוב של השבוע הנוכחי (ISO), null = לא ניתן. */
  feedbackGivenAt: string | null
  /** המיקום בשבוע, למשל "שבוע 3 · יום שלישי (3/7)". ריק לפני תחילת התוכנית. */
  positionLabel: string
  /** רצף ימים בלי לחיצה הגיע לסף ההתראה. */
  inactive: boolean
  /** סך לחיצות על כפתור הבוקר בימי השבוע הנוכחי. */
  clicksThisWeek: number
}

/** שבוע בתוכנית לפי יום-תוכנית (יום 1 = ראשון, לכן 7 ימים לשבוע). 0 לפני שהתחילה. */
export function weekOfProgramDay(programDay: number): number {
  return programDay >= 1 ? Math.ceil(programDay / 7) : 0
}

/** "שבוע 3 · יום שלישי (3/7)" לפי יום-תוכנית; ריק לפני שהתחילה. */
export function positionLabel(programDay: number): string {
  if (programDay < 1) return ''
  const dayInWeek = ((programDay - 1) % 7) + 1
  return `שבוע ${weekOfProgramDay(programDay)} · יום ${calculateWeekdayName(programDay)} (${dayInWeek}/7)`
}

export async function buildParticipantList(
  dataSource: MentorDataSource,
  now: Date,
): Promise<ParticipantListItem[]> {
  // "היום" הוא פר-משתתפת (לפי timezone) ויכול להיות יום לפני/אחרי התאריך לפי UTC — מרחיבים את חלון
  // השליפה ביום אחד כדי לא לפספס triggers של אזורי זמן קיצוניים.
  const utcToday = DateTime.fromJSDate(now).toUTC().toISODate() as string
  const lookbackDate = DateTime.fromISO(utcToday, { zone: 'utc' }).minus({ days: STREAK_LOOKBACK_DAYS + 1 }).toISODate() as string

  const [participants, recentTriggers, mentors, deliveryRows, videoRows, questionnaireWeeks, feedbackWeeks] = await Promise.all([
    dataSource.listParticipants(),
    dataSource.getTriggersSince(lookbackDate),
    dataSource.listMentors(),
    dataSource.getDeliveryCountsByParticipant(),
    dataSource.getVideoSubmissionCountsByParticipant(),
    dataSource.getQuestionnaireWeeks(),
    dataSource.getFeedbackWeeks(),
  ])

  const marksKey = (participantId: string, week: number) => participantId + ':' + week
  const questionnaireSet = new Set(questionnaireWeeks.map((r) => marksKey(r.participant_id, r.week_number)))
  const feedbackByKey = new Map(feedbackWeeks.map((r) => [marksKey(r.participant_id, r.week_number), r]))

  const triggersByParticipant = new Map<string, { calendarDate: string; clickedAt: string | null; contentDayNumber: number; clickCount: number }[]>()
  for (const t of recentTriggers) {
    const list = triggersByParticipant.get(t.participant_id) ?? []
    list.push({ calendarDate: t.calendar_date, clickedAt: t.clicked_at, contentDayNumber: t.content_day_number, clickCount: t.click_count })
    triggersByParticipant.set(t.participant_id, list)
  }

  const deliveryCountsByParticipant = new Map<string, { sent: number; total: number }>()
  for (const d of deliveryRows) {
    const counts = deliveryCountsByParticipant.get(d.participant_id) ?? { sent: 0, total: 0 }
    counts.total++
    if (d.status === 'sent') counts.sent++
    deliveryCountsByParticipant.set(d.participant_id, counts)
  }

  const videoCountByParticipant = new Map<string, number>()
  for (const v of videoRows) {
    videoCountByParticipant.set(v.participant_id, (videoCountByParticipant.get(v.participant_id) ?? 0) + 1)
  }

  const mentorNameById = new Map(mentors.map((m) => [m.user_id, m.full_name]))

  return participants.map((p) => {
    const triggerHistory = triggersByParticipant.get(p.id) ?? []
    const todayDate = getDateStringInZone(now, p.timezone)
    const clickedToday = triggerHistory.some((t) => t.calendarDate === todayDate && t.clickedAt !== null)
    const deliveryCounts = deliveryCountsByParticipant.get(p.id) ?? { sent: 0, total: 0 }
    const programDay = calculateProgramDayNumber(p.day1_date, todayDate)
    const weekNumber = weekOfProgramDay(programDay)
    const clicksThisWeek =
      weekNumber > 0
        ? triggerHistory
            .filter((t) => weekOfProgramDay(t.contentDayNumber) === weekNumber)
            .reduce((sum, t) => sum + t.clickCount, 0)
        : 0

    const missedStreak = calculateMissedStreak(triggerHistory, todayDate, p.status)
    const feedbackMark = weekNumber > 0 ? feedbackByKey.get(marksKey(p.id, weekNumber)) : undefined

    return {
      id: p.id,
      fullName: p.full_name,
      phone: p.phone,
      status: p.status,
      day1Date: p.day1_date,
      timezone: p.timezone,
      contentVersionId: p.content_version_id,
      programDay,
      clickedToday,
      missedStreak,
      positionLabel: positionLabel(programDay),
      inactive: missedStreak !== null && missedStreak >= INACTIVE_ALERT_STREAK,
      feedbackMethod: feedbackMark?.method ?? null,
      feedbackGivenAt: feedbackMark?.given_at ?? null,
      videoCount: videoCountByParticipant.get(p.id) ?? 0,
      deliveriesSent: deliveryCounts.sent,
      deliveriesTotal: deliveryCounts.total,
      assignedMentorId: p.assigned_mentor_id,
      assignedMentorName: p.assigned_mentor_id ? (mentorNameById.get(p.assigned_mentor_id) ?? null) : null,
      weekNumber,
      questionnaireDone: weekNumber > 0 && questionnaireSet.has(marksKey(p.id, weekNumber)),
      feedbackGiven: feedbackMark !== undefined,
      clicksThisWeek,
    }
  })
}

/** ממיין לתשומת-לב: רצף גבוה יותר קודם, מי שהרצף לא רלוונטי לו (null) שוקע לתחתית, שוברי שוויון לפי שם. */
export function sortParticipantsByAttention(items: ParticipantListItem[]): ParticipantListItem[] {
  return [...items].sort((a, b) => {
    const aStreak = a.missedStreak ?? -1
    const bStreak = b.missedStreak ?? -1
    if (aStreak !== bStreak) return bStreak - aStreak
    return a.fullName.localeCompare(b.fullName)
  })
}

export interface DeliveryHistoryItem {
  messageId: string
  contentDayNumber: number
  sendOffsetTime: string
  bodyPreview: string
  status: string
  sentAt: string | null
}

export interface VideoSubmissionItem {
  id: string
  videoUrl: string
  submittedAt: string
}

export interface QuestionnaireResponseItem {
  questionnaireNumber: number
  weekNumber: number
  submittedAt: string
  answers: Array<{ question: string; answer: string }>
}

export interface ParticipantFileItem {
  id: string
  questionnaireNumber: number
  weekNumber: number
  sizeBytes: number
  uploadedAt: string
}

export interface FeedbackItem {
  weekNumber: number
  method: 'phone' | 'voice' | 'text'
  notes: string | null
  givenAt: string
}

/** שורה בטבלת השבועות בדף הנרשמת. */
export interface WeekRowItem {
  weekNumber: number
  isCurrent: boolean
  /** הודעות שנשלחו / סה"כ הודעות בשבוע (לפי ימי התוכן). */
  messagesSent: number
  messagesTotal: number
  videoCount: number
  questionnaireFilled: boolean
  files: ParticipantFileItem[]
  feedback: FeedbackItem | null
}

export interface ParticipantDetailView {
  id: string
  fullName: string
  phone: string
  status: string
  timezone: string
  day1Date?: string
  assignedMentorId: string | null
  deliveries: DeliveryHistoryItem[]
  videoSubmissions: VideoSubmissionItem[]
  /** שבוע נוכחי בתוכנית (0 = עוד לא התחילה). */
  weekNumber: number
  /** המיקום בשבוע, למשל "שבוע 3 · יום שלישי (3/7)". */
  positionLabel: string
  questionnaires: QuestionnaireResponseItem[]
  files: ParticipantFileItem[]
  feedback: FeedbackItem[]
  /** שורה לכל שבוע מ-1 עד השבוע הנוכחי. */
  weeks: WeekRowItem[]
}

// תשובות מגיעות מ-Make/Fillout כאובייקט חופשי — ממירים לזוגות שאלה/תשובה להצגה.
function answersToPairs(answers: Record<string, unknown> | null): Array<{ question: string; answer: string }> {
  if (!answers) return []
  return Object.entries(answers).map(([question, value]) => ({
    question,
    answer: typeof value === 'string' ? value : JSON.stringify(value),
  }))
}

const BODY_PREVIEW_LENGTH = 60

export async function buildParticipantDetail(
  dataSource: MentorDataSource,
  participantId: string,
  now: Date = new Date(),
): Promise<ParticipantDetailView | null> {
  const participant = await dataSource.getParticipant(participantId)
  if (!participant) return null

  const [deliveries, videoSubmissions, questionnaireRows, feedbackRows, fileRows] = await Promise.all([
    dataSource.getDeliveriesForParticipant(participantId),
    dataSource.getVideoSubmissionsForParticipant(participantId),
    dataSource.getQuestionnaireResponsesForParticipant(participantId),
    dataSource.getFeedbackForParticipant(participantId),
    dataSource.getFilesForParticipant(participantId),
  ])
  const todayDate = getDateStringInZone(now, participant.timezone)
  const currentWeek = weekOfProgramDay(calculateProgramDayNumber(participant.day1_date, todayDate))
  const feedbackItems: FeedbackItem[] = feedbackRows.map((f) => ({ weekNumber: f.week_number, method: f.method, notes: f.notes, givenAt: f.given_at }))
  const fileItems: ParticipantFileItem[] = fileRows.map((f) => ({
    id: f.id,
    questionnaireNumber: f.questionnaire_number,
    weekNumber: f.week_number,
    sizeBytes: f.size_bytes,
    uploadedAt: f.uploaded_at,
  }))
  const videoWeek = (iso: string) =>
    weekOfProgramDay(calculateProgramDayNumber(participant.day1_date, getDateStringInZone(new Date(iso), participant.timezone)))
  const weeks: WeekRowItem[] = Array.from({ length: Math.max(0, currentWeek) }, (_, i) => {
    const week = i + 1
    const weekDeliveries = deliveries.filter((d) => weekOfProgramDay(d.content_day_number) === week)
    return {
      weekNumber: week,
      isCurrent: week === currentWeek,
      messagesSent: weekDeliveries.filter((d) => d.status === 'sent').length,
      messagesTotal: weekDeliveries.length,
      videoCount: videoSubmissions.filter((v) => videoWeek(v.submitted_at) === week).length,
      // קובץ PDF של השבוע (מ-Make או העלאה ידנית) נחשב גם הוא כמילוי שאלון.
      questionnaireFilled: questionnaireRows.some((q) => q.week_number === week) || fileItems.some((f) => f.weekNumber === week),
      files: fileItems.filter((f) => f.weekNumber === week),
      feedback: feedbackItems.find((f) => f.weekNumber === week) ?? null,
    }
  })

  return {
    weeks,
    id: participant.id,
    fullName: participant.full_name,
    phone: participant.phone,
    status: participant.status,
    timezone: participant.timezone,
    day1Date: participant.day1_date,
    assignedMentorId: participant.assigned_mentor_id,
    weekNumber: weekOfProgramDay(calculateProgramDayNumber(participant.day1_date, todayDate)),
    positionLabel: positionLabel(calculateProgramDayNumber(participant.day1_date, todayDate)),
    questionnaires: questionnaireRows.map((r) => ({
      questionnaireNumber: r.questionnaire_number,
      weekNumber: r.week_number,
      submittedAt: r.submitted_at,
      answers: answersToPairs(r.answers),
    })),
    files: fileItems,
    feedback: feedbackItems,
    deliveries: [...deliveries]
      .sort((a, b) => a.scheduled_for.localeCompare(b.scheduled_for))
      .map((d) => ({
        messageId: d.message_id,
        contentDayNumber: d.content_day_number,
        sendOffsetTime: d.send_offset_time,
        bodyPreview:
          d.body_text.length > BODY_PREVIEW_LENGTH ? `${d.body_text.slice(0, BODY_PREVIEW_LENGTH)}…` : d.body_text,
        status: d.status,
        sentAt: d.sent_at,
      })),
    videoSubmissions: videoSubmissions.map((v) => ({
      id: v.id,
      videoUrl: v.video_url,
      submittedAt: v.submitted_at,
    })),
  }
}

export function canDeleteParticipant(counts: { triggers: number; deliveries: number; videoSubmissions: number }): boolean {
  return counts.triggers === 0 && counts.deliveries === 0 && counts.videoSubmissions === 0
}

export interface DashboardSummary {
  active: number
  completed: number
  /** פעילות שלא לחצו 4 ימים ומעלה (אותו סף של תג "לא פעילה" והתראת המנחה). */
  inactive: number
  /** יום 1 שלהן ב-30 הימים האחרונים (או בעתיד) — הצטרפו בחודש האחרון. */
  joinedLastMonth: number
  openLiveQuestions: number
}

/** מספרים לדשבורד הכללי. "לא פעילה" נספרת רק בין מנויות פעילות (לא בין שסיימו). */
export function buildDashboardSummary(
  participants: Pick<ParticipantListItem, 'status' | 'inactive' | 'day1Date'>[],
  liveQuestions: { isAnswered: boolean }[],
  now: Date = new Date(),
): DashboardSummary {
  const active = participants.filter((p) => p.status === 'active')
  const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  return {
    active: active.length,
    completed: participants.filter((p) => p.status === 'completed').length,
    inactive: active.filter((p) => p.inactive).length,
    joinedLastMonth: participants.filter((p) => p.day1Date !== undefined && p.day1Date >= cutoff).length,
    openLiveQuestions: liveQuestions.filter((q) => !q.isAnswered).length,
  }
}
