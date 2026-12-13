-- hachamama-parenting-program/server/migrations/0015_activity_logs.sql
-- לוג פעילות: קריאות נכנסות (webhooks, crons) ויוצאות (Make). מטא-דאטה בלבד — בלי גוף בקשה ובלי טלפונים.
-- תוספתי בלבד. להריץ ב-Supabase SQL Editor *לפני* פריסת הקוד (הקוד עובד גם בלי הטבלה, פשוט לא רושם).
create table activity_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  direction text not null check (direction in ('inbound', 'outbound', 'cron')),
  source text not null,
  method text,
  path text,
  status_code int,
  ok boolean not null,
  duration_ms int,
  error text,
  meta jsonb
);
create index idx_activity_logs_created on activity_logs (created_at desc);

alter table activity_logs enable row level security;
-- SECURITY: מנחות קוראות בלבד. כתיבה ומחיקה (שמירה 30 יום) רק דרך service role.
create policy activity_logs_select_mentor on activity_logs
  for select to authenticated using (exists (select 1 from mentors where user_id = auth.uid()));

-- אימות: select count(*) from activity_logs;  (צפוי 0 מיד אחרי ההרצה)
