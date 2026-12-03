// שכבת גישה ל-Supabase לצורכי הדשבורד — thin adapter, לא נבדק ישירות (כמו
// server/src/repository/supabase-impl.ts). הלוגיקה שכן שווה בדיקה נמצאת ב-mentor-view.ts,
// שמקבל MentorDataSource כפרמטר ונבדק מול fake פשוט.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface ParticipantRecord {
  id: string
  full_name: string
  phone: string
  status: string
  day1_date: string
  assigned_mentor_id: string | null
  timezone: string
  content_version_id: string
}

export interface MentorRecord {
  user_id: string
  full_name: string
}

export interface TriggerHistoryRecord {
  participant_id: string
  calendar_date: string
  clicked_at: string | null
  content_day_number: number
  click_count: number
}

export type FeedbackMethod = 'phone' | 'voice' | 'text'

export interface WeekMarkRecord {
  participant_id: string
  week_number: number
}

/** משוב מנחה לשבוע — לתצוגה ברשימה (שיטה + מתי ניתן), בלי ההערות החופשיות. */
export interface FeedbackMarkRecord extends WeekMarkRecord {
  method: 'phone' | 'voice' | 'text'
  given_at: string
}

export interface QuestionnaireResponseRecord {
  questionnaire_number: number
  week_number: number
  submitted_at: string
  answers: Record<string, unknown> | null
}

export interface ParticipantFileRecord {
  id: string
  questionnaire_number: number
  week_number: number
  size_bytes: number
  uploaded_at: string
}

export interface FeedbackRecord {
  week_number: number
  method: FeedbackMethod
  notes: string | null
  given_at: string
}

export interface DeliveryCountRecord {
  participant_id: string
  status: string
}

export interface VideoCountRecord {
  participant_id: string
}

export interface DeliveryRecord {
  message_id: string
  status: string
  sent_at: string | null
  scheduled_for: string
  content_day_number: number
  send_offset_time: string
  body_text: string
}

export interface VideoSubmissionRecord {
  id: string
  video_url: string
  submitted_at: string
}

export interface MentorDataSource {
  listParticipants(): Promise<ParticipantRecord[]>
  getTriggersSince(fromDate: string): Promise<TriggerHistoryRecord[]>
  getDeliveryCountsByParticipant(): Promise<DeliveryCountRecord[]>
  getVideoSubmissionCountsByParticipant(): Promise<VideoCountRecord[]>
  getParticipant(id: string): Promise<ParticipantRecord | null>
  getDeliveriesForParticipant(participantId: string): Promise<DeliveryRecord[]>
  getVideoSubmissionsForParticipant(participantId: string): Promise<VideoSubmissionRecord[]>
  listMentors(): Promise<MentorRecord[]>
  createParticipant(input: {
    fullName: string
    phone: string
    day1Date: string
    assignedMentorId: string | null
    timezone: string
  }): Promise<ParticipantRecord>
  updateParticipant(
    id: string,
    input: {
      fullName: string
      phone: string
      status: string
      assignedMentorId: string | null
      timezone: string
      day1Date?: string
      contentVersionId?: string
    },
  ): Promise<void>
  deleteParticipant(id: string): Promise<void>
  getParticipantHistoryCounts(id: string): Promise<{ triggers: number; deliveries: number; videoSubmissions: number }>
  // מעקב (מיגרציה 0012): מילוי שאלון, משוב מנחה
  getQuestionnaireWeeks(): Promise<WeekMarkRecord[]>
  getFeedbackWeeks(): Promise<FeedbackMarkRecord[]>
  getQuestionnaireResponsesForParticipant(participantId: string): Promise<QuestionnaireResponseRecord[]>
  getFeedbackForParticipant(participantId: string): Promise<FeedbackRecord[]>
  getFilesForParticipant(participantId: string): Promise<ParticipantFileRecord[]>
  saveFeedback(input: {
    participantId: string
    weekNumber: number
    method: FeedbackMethod
    notes: string | null
    givenBy: string | null
  }): Promise<void>
  deleteFeedback(participantId: string, weekNumber: number): Promise<void>
}

// אין generated types ל-Supabase בפרויקט הזה (מגבלה ידועה, תואמת ל-server) — cast מפורש
// בנקודה היחידה שבה יש embedded relation (messages דרך message_deliveries).
interface DeliveryQueryRow {
  message_id: string
  status: string
  sent_at: string | null
  scheduled_for: string
  messages: { content_day_number: number; send_offset_time: string; body_text: string }
}

export function createSupabaseMentorDataSource(supabase: SupabaseClient): MentorDataSource {
  return {
    async listParticipants() {
      const { data, error } = await supabase
        .from('participants')
        .select('id, full_name, phone, status, day1_date, assigned_mentor_id, timezone, content_version_id')
        .order('full_name', { ascending: true })
      if (error) throw error
      return data as ParticipantRecord[]
    },

    async getTriggersSince(fromDate) {
      const { data, error } = await supabase
        .from('daily_triggers')
        .select('participant_id, calendar_date, clicked_at, content_day_number, click_count')
        .gte('calendar_date', fromDate)
      if (error) throw error
      return data as TriggerHistoryRecord[]
    },

    async getDeliveryCountsByParticipant() {
      const { data, error } = await supabase.from('message_deliveries').select('participant_id, status')
      if (error) throw error
      return data as DeliveryCountRecord[]
    },

    async getVideoSubmissionCountsByParticipant() {
      const { data, error } = await supabase.from('video_submissions').select('participant_id')
      if (error) throw error
      return data as VideoCountRecord[]
    },

    async getParticipant(id) {
      const { data, error } = await supabase
        .from('participants')
        .select('id, full_name, phone, status, day1_date, assigned_mentor_id, timezone, content_version_id')
        .eq('id', id)
        .maybeSingle()
      if (error) throw error
      return (data as ParticipantRecord | null) ?? null
    },

    async getDeliveriesForParticipant(participantId) {
      const { data, error } = await supabase
        .from('message_deliveries')
        .select('message_id, status, sent_at, scheduled_for, messages(content_day_number, send_offset_time, body_text)')
        .eq('participant_id', participantId)
        .order('scheduled_for', { ascending: true })
      if (error) throw error
      return (data as unknown as DeliveryQueryRow[]).map((row) => ({
        message_id: row.message_id,
        status: row.status,
        sent_at: row.sent_at,
        scheduled_for: row.scheduled_for,
        content_day_number: row.messages.content_day_number,
        send_offset_time: row.messages.send_offset_time,
        body_text: row.messages.body_text,
      }))
    },

    async getVideoSubmissionsForParticipant(participantId) {
      const { data, error } = await supabase
        .from('video_submissions')
        .select('id, video_url, submitted_at')
        .eq('participant_id', participantId)
        .order('submitted_at', { ascending: false })
      if (error) throw error
      return data as VideoSubmissionRecord[]
    },

    async listMentors() {
      const { data, error } = await supabase.from('mentors').select('user_id, full_name').order('full_name', { ascending: true })
      if (error) throw error
      return data as MentorRecord[]
    },

    async createParticipant(input) {
      const { data, error } = await supabase
        .from('participants')
        .insert({
          full_name: input.fullName,
          phone: input.phone,
          signup_source_ref: 'mentor-dashboard',
          signup_at: new Date().toISOString(),
          day1_date: input.day1Date,
          assigned_mentor_id: input.assignedMentorId,
          timezone: input.timezone,
        })
        .select('id, full_name, phone, status, day1_date, assigned_mentor_id, timezone, content_version_id')
        .single()
      if (error) throw error
      return data as ParticipantRecord
    },

    async updateParticipant(id, input) {
      const { error } = await supabase
        .from('participants')
        .update({
          full_name: input.fullName,
          phone: input.phone,
          status: input.status,
          assigned_mentor_id: input.assignedMentorId,
          timezone: input.timezone,
          ...(input.day1Date ? { day1_date: input.day1Date } : {}),
          ...(input.contentVersionId ? { content_version_id: input.contentVersionId } : {}),
        })
        .eq('id', id)
      if (error) throw error
    },

    async deleteParticipant(id) {
      const { error } = await supabase.from('participants').delete().eq('id', id)
      if (error) throw error
    },

    async getQuestionnaireWeeks() {
      // שאלון נחשב כמולא כשהתקבל קובץ התשובות (participant_files) או שנשמרה שורת תשובות.
      const [responses, files] = await Promise.all([
        supabase.from('questionnaire_responses').select('participant_id, week_number'),
        supabase.from('participant_files').select('participant_id, week_number'),
      ])
      if (responses.error) throw responses.error
      if (files.error) throw files.error
      return [...(responses.data as WeekMarkRecord[]), ...(files.data as WeekMarkRecord[])]
    },

    async getFeedbackWeeks() {
      const { data, error } = await supabase.from('mentor_feedback').select('participant_id, week_number, method, given_at')
      if (error) throw error
      return data as FeedbackMarkRecord[]
    },

    async getQuestionnaireResponsesForParticipant(participantId) {
      const { data, error } = await supabase
        .from('questionnaire_responses')
        .select('questionnaire_number, week_number, submitted_at, answers')
        .eq('participant_id', participantId)
        .order('week_number', { ascending: false })
      if (error) throw error
      return data as QuestionnaireResponseRecord[]
    },

    // PDF של תשובות שאלון. נתיב האחסון לא נשלף לדפדפן — הקישור החתום נוצר בשרת (actions.ts).
    async getFilesForParticipant(participantId) {
      const { data, error } = await supabase
        .from('participant_files')
        .select('id, questionnaire_number, week_number, size_bytes, uploaded_at')
        .eq('participant_id', participantId)
        .order('uploaded_at', { ascending: false })
      if (error) throw error
      return data as ParticipantFileRecord[]
    },

    async getFeedbackForParticipant(participantId) {
      const { data, error } = await supabase
        .from('mentor_feedback')
        .select('week_number, method, notes, given_at')
        .eq('participant_id', participantId)
        .order('week_number', { ascending: false })
      if (error) throw error
      return data as FeedbackRecord[]
    },

    async saveFeedback(input) {
      const { error } = await supabase.from('mentor_feedback').upsert(
        {
          participant_id: input.participantId,
          week_number: input.weekNumber,
          method: input.method,
          notes: input.notes,
          given_by: input.givenBy,
          given_at: new Date().toISOString(),
        },
        { onConflict: 'participant_id,week_number' },
      )
      if (error) throw error
    },

    async deleteFeedback(participantId, weekNumber) {
      const { error } = await supabase
        .from('mentor_feedback')
        .delete()
        .eq('participant_id', participantId)
        .eq('week_number', weekNumber)
      if (error) throw error
    },

    async getParticipantHistoryCounts(id) {
      const [triggers, deliveries, videoSubmissions] = await Promise.all([
        supabase.from('daily_triggers').select('id', { count: 'exact', head: true }).eq('participant_id', id),
        supabase.from('message_deliveries').select('id', { count: 'exact', head: true }).eq('participant_id', id),
        supabase.from('video_submissions').select('id', { count: 'exact', head: true }).eq('participant_id', id),
      ])
      if (triggers.error) throw triggers.error
      if (deliveries.error) throw deliveries.error
      if (videoSubmissions.error) throw videoSubmissions.error
      return {
        triggers: triggers.count ?? 0,
        deliveries: deliveries.count ?? 0,
        videoSubmissions: videoSubmissions.count ?? 0,
      }
    },
  }
}
