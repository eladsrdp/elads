// שאלות ללייב (מיגרציה 0012) — קריאה ועדכון "נענתה" ע"י מנחות. הכתיבה של שאלות חדשות נעשית
// רק ב-webhooks (service role). RLS: מנחות SELECT+UPDATE בלבד.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface LiveQuestionItem {
  id: string
  question: string
  source: 'weekly' | 'standalone'
  weekNumber: number | null
  isAnswered: boolean
  createdAt: string
  participantName: string
}

export interface LiveQuestionsDataSource {
  listLiveQuestions(): Promise<LiveQuestionItem[]>
  setAnswered(id: string, isAnswered: boolean): Promise<void>
}

interface LiveQuestionQueryRow {
  id: string
  question: string
  source: 'weekly' | 'standalone'
  week_number: number | null
  is_answered: boolean
  created_at: string
  participants: { full_name: string } | null
}

export function createSupabaseLiveQuestionsDataSource(supabase: SupabaseClient): LiveQuestionsDataSource {
  return {
    async listLiveQuestions() {
      const { data, error } = await supabase
        .from('live_questions')
        .select('id, question, source, week_number, is_answered, created_at, participants(full_name)')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data as unknown as LiveQuestionQueryRow[]).map((r) => ({
        id: r.id,
        question: r.question,
        source: r.source,
        weekNumber: r.week_number,
        isAnswered: r.is_answered,
        createdAt: r.created_at,
        participantName: r.participants?.full_name ?? '—',
      }))
    },

    async setAnswered(id, isAnswered) {
      const { error } = await supabase.from('live_questions').update({ is_answered: isAnswered }).eq('id', id)
      if (error) throw error
    },
  }
}
