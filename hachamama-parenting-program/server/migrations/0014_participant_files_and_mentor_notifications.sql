-- hachamama-parenting-program/server/migrations/0014_participant_files_and_mentor_notifications.sql
-- 1) PDF של תשובות שאלון פר-נרשמת (מגיע מ-Make), באקט פרטי.
-- 2) מניעת התראות כפולות למנחה (מילוי שאלון / 4 ימים בלי פעילות).
-- תוספתי בלבד. להריץ ב-Supabase SQL Editor *לפני* פריסת הקוד, ולאמת עם השאילתות בסוף.

-- SECURITY: באקט פרטי (public=false). אין policies על storage.objects בכוונה — רק ה-service role
-- (השרת) כותב וקורא, והדשבורד מקבל קישור חתום קצר-מועד (60 שניות) אחרי בדיקת מנחה.
-- הבאקט 'media' הקיים ציבורי — לא משתמשים בו לקבצים עם תשובות אישיות.
insert into storage.buckets (id, name, public)
values ('participant-files', 'participant-files', false)
on conflict (id) do update set public = false;

create table participant_files (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  questionnaire_number int not null,
  week_number int not null check (week_number >= 1),
  storage_path text not null,
  original_name text,
  size_bytes int not null check (size_bytes > 0),
  uploaded_at timestamptz not null default now()
);
create index idx_participant_files_participant on participant_files (participant_id, uploaded_at desc);

alter table participant_files enable row level security;
create policy participant_files_select_mentor on participant_files
  for select to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));
-- כתיבה: רק service role (ה-webhook) — אין policy ל-insert/update/delete.

-- מניעת כפילויות בהתראות למנחה. ref_key: למילוי שאלון = מספר השאלון; לחוסר פעילות = תאריך תחילת הרצף.
create table mentor_notifications (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  kind text not null check (kind in ('questionnaire_filled', 'inactive_4_days')),
  ref_key text not null,
  sent_at timestamptz not null default now(),
  unique (participant_id, kind, ref_key)
);
alter table mentor_notifications enable row level security;
-- בלי policies: נגיש רק ל-service role.

-- שאילתות אימות (צפוי: שורה אחת בכל אחת, והבאקט public = false):
-- select id, public from storage.buckets where id = 'participant-files';
-- select table_name from information_schema.tables where table_name in ('participant_files','mentor_notifications');
