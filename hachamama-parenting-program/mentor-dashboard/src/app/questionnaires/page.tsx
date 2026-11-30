// שאלונים לפי שבועות — מיפוי שבוע↔שאלון. נדרש כדי שמילוי שאלון ישויך לשבוע הנכון.
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseQuestionnairesDataSource } from '@/lib/questionnaires-data-source'
import { DashboardHeader } from '@/components/dashboard-header'
import { pageWrapperStyle } from '@/lib/brand'
import { QuestionnairesTable } from './questionnaires-table'

export default async function QuestionnairesPage() {
  const supabase = await createSupabaseServerClient()
  const rows = await createSupabaseQuestionnairesDataSource(supabase).list()

  return (
    <>
      <DashboardHeader active="questionnaires" />
      <main style={pageWrapperStyle}>
        <h1>שאלונים לפי שבועות</h1>
        <QuestionnairesTable initialRows={rows} />
      </main>
    </>
  )
}
