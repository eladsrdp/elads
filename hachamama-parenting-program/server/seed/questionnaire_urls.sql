-- hachamama-parenting-program/server/seed/questionnaire_urls.sql
-- קישורי שאלוני Fillout לטבלת questionnaires: שאלונים 1-12.
-- שאלונים 1 ו-2 = הטפסים החדשים (מחזור 11/26), והם מחליפים את 1 ו-2 הישנים.
-- שאלונים 3-12 = הטפסים הישנים (שם הטופס ב-Fillout = מספר השאלון = מספר השבוע).
-- להריץ ב-Supabase SQL Editor *אחרי* מיגרציה 0013. בטוח להריץ שוב (upsert).
-- "שאלה ללייב" (dd7MSHyn1eus) הוא טופס שאלות ללייב, לא שאלון שבועי — לא נכלל.
insert into questionnaires (questionnaire_number, week_number, title, url) values
  (1,  1,  'סיכום שבוע ראשון (11/26)', 'https://forms.fillout.com/t/6qEviC6rPBus'),
  (2,  2,  'סיכום שבוע שני (11/26)',   'https://forms.fillout.com/t/6KZTKN2aFbus'),
  (3,  3,  'שאלון 3',  'https://forms.fillout.com/t/2yoGgjjYvkus'),
  (4,  4,  'שאלון 4',  'https://forms.fillout.com/t/ikudKGFXFKus'),
  (5,  5,  'שאלון 5',  'https://forms.fillout.com/t/h478e6v8gLus'),
  (6,  6,  'שאלון 6',  'https://forms.fillout.com/t/1TxRP9rVV9us'),
  (7,  7,  'שאלון 7',  'https://forms.fillout.com/t/boi4DRMhdRus'),
  (8,  8,  'שאלון 8',  'https://forms.fillout.com/t/216QmkGCJsus'),
  (9,  9,  'שאלון 9',  'https://forms.fillout.com/t/w7zdrFYGYUus'),
  (10, 10, 'שאלון 10', 'https://forms.fillout.com/t/42wsdJowHEus'),
  (11, 11, 'שאלון 11', 'https://forms.fillout.com/t/1qA4bCFNGAus'),
  (12, 12, 'שאלון 12', 'https://forms.fillout.com/t/d8BZxTnqnKus')
on conflict (questionnaire_number) do update
  set week_number = excluded.week_number,
      title = excluded.title,
      url = excluded.url;

-- אימות — צפוי 12 שורות עם url:
-- select questionnaire_number, week_number, url from questionnaires order by questionnaire_number;
