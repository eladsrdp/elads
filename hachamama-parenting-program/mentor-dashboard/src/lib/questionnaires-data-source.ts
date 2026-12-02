// טבלת שאלונים לפי שבועות (מיגרציה 0012) — איזה שאלון שייך לאיזה שבוע בתוכנית.
// RLS: מנחות קוראות וכותבות. ה-webhook של מילוי שאלון משתמש בטבלה כדי לשייך תשובה לשבוע.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface QuestionnaireRecord {
  questionnaire_number: number
  week_number: number
  title: string | null
  /** קישור לשאלון (https בלבד, מיגרציה 0013). */
  url: string | null
}

export interface QuestionnairesDataSource {
  list(): Promise<QuestionnaireRecord[]>
  /** יוצר או מעדכן (לפי מספר שאלון). */
  save(input: { questionnaireNumber: number; weekNumber: number; title: string | null; url: string | null }): Promise<void>
  /** מעדכן שאלון קיים, כולל שינוי המספר עצמו. */
  update(
    oldNumber: number,
    input: { questionnaireNumber: number; weekNumber: number; title: string | null; url: string | null },
  ): Promise<void>
  remove(questionnaireNumber: number): Promise<void>
}

export function createSupabaseQuestionnairesDataSource(supabase: SupabaseClient): QuestionnairesDataSource {
  return {
    async list() {
      const { data, error } = await supabase
        .from('questionnaires')
        .select('questionnaire_number, week_number, title, url')
        .order('week_number', { ascending: true })
        .order('questionnaire_number', { ascending: true })
      if (error) throw error
      return data as QuestionnaireRecord[]
    },

    async save(input) {
      const { error } = await supabase.from('questionnaires').upsert(
        { questionnaire_number: input.questionnaireNumber, week_number: input.weekNumber, title: input.title, url: input.url },
        { onConflict: 'questionnaire_number' },
      )
      if (error) throw error
    },

    async update(oldNumber, input) {
      const { error } = await supabase
        .from('questionnaires')
        .update({ questionnaire_number: input.questionnaireNumber, week_number: input.weekNumber, title: input.title, url: input.url })
        .eq('questionnaire_number', oldNumber)
      if (error) throw error
    },

    async remove(questionnaireNumber) {
      const { error } = await supabase.from('questionnaires').delete().eq('questionnaire_number', questionnaireNumber)
      if (error) throw error
    },
  }
}
