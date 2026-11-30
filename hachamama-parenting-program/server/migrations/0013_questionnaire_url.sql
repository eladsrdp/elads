-- hachamama-parenting-program/server/migrations/0013_questionnaire_url.sql
-- קישור לשאלון (Fillout) בטבלת questionnaires — כדי שהמערכת/הצוות יוכלו לשלוח ולהציג את הלינק.
-- תוספתי בלבד (עמודה nullable). להריץ ב-Supabase SQL Editor *לפני* פריסת הקוד, ולאמת עם השאילתה בסוף.
-- SECURITY: רק https — חוסם javascript:/data: ולינקים לא מוצפנים שיוצגו כקישור במסך.
alter table questionnaires
  add column url text check (url is null or url ~ '^https://');

-- שאילתת אימות — צפוי שורה אחת:
-- select column_name from information_schema.columns where table_name='questionnaires' and column_name='url';
