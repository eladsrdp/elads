-- hachamama-parenting-program/server/migrations/0012_tracking_and_live_questions.sql
-- פגישת 24.11: מעקב בדשבורד (מילוי שאלון, משוב מנחה, ספירת לחיצות) + איסוף שאלות ללייב
-- + טבלת שאלונים לפי שבועות. הכל תוספתי (טבלאות חדשות + עמודה אחת עם default) — בטוח להריץ
-- לפני הפריסה של הקוד החדש, והקוד הישן ממשיך לעבוד בלעדיה.
-- !! להריץ ב-Supabase SQL Editor *לפני* פריסת הקוד (לקח מ-2026-11-18) ולאמת עם שאילתת הבדיקה בסוף.

-- 1) שאלונים לפי שבועות: איזה שאלון שייך לאיזה שבוע בתוכנית.
-- המנחות/הצוות מנהלים את הטבלה הזו (מסך /questionnaires). webhook מילוי השאלון משתמש בה כדי
-- לשייך תשובה לשבוע; אם שאלון לא רשום כאן — השבוע נגזר מיום-התוכנית של הנרשמת.
create table questionnaires (
  questionnaire_number int primary key,
  week_number int not null check (week_number >= 1),
  title text,
  created_at timestamptz not null default now()
);
create index idx_questionnaires_week on questionnaires (week_number);

-- 2) מילוי שאלון פר-נרשמת. נכתב ע"י ה-webhook (service role); מנחות קוראות בלבד.
-- SECURITY: answers מכיל תשובות אישיות (PII פוטנציאלי) — נגיש רק למנחות דרך RLS, לא מיוצא.
create table questionnaire_responses (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  questionnaire_number int not null,
  week_number int not null check (week_number >= 1),
  answers jsonb,
  submitted_at timestamptz not null default now(),
  unique (participant_id, questionnaire_number)
);
create index idx_questionnaire_responses_week on questionnaire_responses (week_number);

-- 3) משוב מנחה: "נתתי משוב" לשבוע, באיזה אופן, ותוכן חופשי. (מחליף את "שיחת טלפון".)
create table mentor_feedback (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  week_number int not null check (week_number >= 1),
  method text not null check (method in ('phone', 'voice', 'text')),
  notes text,
  given_by uuid references mentors(user_id) on delete set null,
  given_at timestamptz not null default now(),
  unique (participant_id, week_number)
);

-- 4) שאלות ללייב — משאלון שבועי (source='weekly') או מהטופס הקבוע ב-Fillout דרך Make (source='standalone').
create table live_questions (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 2000),
  source text not null check (source in ('weekly', 'standalone')),
  week_number int check (week_number >= 1),
  is_answered boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_live_questions_open on live_questions (created_at) where is_answered = false;

-- 5) ספירת לחיצות על כפתור הבוקר (clicked_at נשאר = הלחיצה הראשונה).
alter table daily_triggers add column click_count int not null default 0;

create or replace function increment_trigger_click(p_trigger_id uuid)
returns void
language sql
security invoker
as $$
  update daily_triggers set click_count = click_count + 1 where id = p_trigger_id;
$$;
-- SECURITY: רק ה-service role (המנוע) קורא לזה; לא חשוף ל-anon/authenticated.
revoke execute on function increment_trigger_click(uuid) from public, anon, authenticated;

-- RLS. service role עוקף RLS, ולכן הכתיבה של ה-webhooks לא צריכה policy.
alter table questionnaires enable row level security;
alter table questionnaire_responses enable row level security;
alter table mentor_feedback enable row level security;
alter table live_questions enable row level security;

create policy questionnaires_select_mentor on questionnaires
  for select to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));
create policy questionnaires_insert_mentor on questionnaires
  for insert to authenticated with check (exists (select 1 from mentors where user_id = auth.uid()));
create policy questionnaires_update_mentor on questionnaires
  for update to authenticated using (exists (select 1 from mentors where user_id = auth.uid()))
  with check (exists (select 1 from mentors where user_id = auth.uid()));
create policy questionnaires_delete_mentor on questionnaires
  for delete to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));

create policy questionnaire_responses_select_mentor on questionnaire_responses
  for select to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));

create policy mentor_feedback_select_mentor on mentor_feedback
  for select to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));
create policy mentor_feedback_insert_mentor on mentor_feedback
  for insert to authenticated with check (exists (select 1 from mentors where user_id = auth.uid()));
create policy mentor_feedback_update_mentor on mentor_feedback
  for update to authenticated using (exists (select 1 from mentors where user_id = auth.uid()))
  with check (exists (select 1 from mentors where user_id = auth.uid()));
create policy mentor_feedback_delete_mentor on mentor_feedback
  for delete to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));

create policy live_questions_select_mentor on live_questions
  for select to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));
create policy live_questions_update_mentor on live_questions
  for update to authenticated using (exists (select 1 from mentors where user_id = auth.uid()))
  with check (exists (select 1 from mentors where user_id = auth.uid()));

-- שאילתת אימות (להריץ אחרי המיגרציה): צפוי 4 טבלאות + העמודה click_count
-- select table_name from information_schema.tables where table_name in
--   ('questionnaires','questionnaire_responses','mentor_feedback','live_questions');
-- select column_name from information_schema.columns where table_name='daily_triggers' and column_name='click_count';
