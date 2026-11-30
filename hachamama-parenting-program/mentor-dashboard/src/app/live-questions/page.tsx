// שאלות ללייב — כל השאלות (מהשאלון השבועי ומהטופס הקבוע) במקום אחד, לקראת הלייב הקרוב.
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseLiveQuestionsDataSource } from '@/lib/live-questions-data-source'
import { DashboardHeader } from '@/components/dashboard-header'
import { pageWrapperStyle } from '@/lib/brand'
import { LiveQuestionsList } from './live-questions-list'

export default async function LiveQuestionsPage() {
  const supabase = await createSupabaseServerClient()
  const questions = await createSupabaseLiveQuestionsDataSource(supabase).listLiveQuestions()

  return (
    <>
      <DashboardHeader active="live" />
      <main style={pageWrapperStyle}>
        <h1>שאלות ללייב</h1>
        <LiveQuestionsList initialQuestions={questions} />
      </main>
    </>
  )
}
