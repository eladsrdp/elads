# Hachamama Mentor Dashboard (Plan D)

## ⚠️ זו האפליקציה המאוחדת (2026-08-05)

`hachamama-parenting-program/server/` (הישן) ו-`mentor-dashboard/` (הזו) מוזגו לאפליקציה
אחת — הכל (webhooks, cron jobs, לינק הסרטון הציבורי, דשבורד המנחות) רץ כאן, ב-Vercel
project אחד. `server/` נשאר בריפו בלי להימחק (בכוונה, לצורך השוואה/rollback), אבל
**אחרי שהמעבר יאושר בפועל הוא לא צריך להיפרס יותר**. ראו
`docs/plans/2026-08-05-unify-into-single-app-plan.md` לתוכנית המלאה ולצ'קליסט המעבר
(עדכון URLs ב-Make.com וב-cron-job.org).

## Endpoints (מאוחד)

| Method | Path | הגנה | תפקיד |
|---|---|---|---|
| POST | `/api/webhooks/signup` | `Authorization: Bearer $SIGNUP_WEBHOOK_SECRET` | יוצר נרשם חדש |
| POST | `/api/webhooks/make/button-click` | `Authorization: Bearer $MAKE_WEBHOOK_SECRET` | Make מעביר לחיצת כפתור |
| GET/POST | `/api/cron/generate-daily` | `Authorization: Bearer $CRON_SECRET` | יוצרת רק את ה-trigger (לא message_deliveries, ראו למטה). אידמפוטנטית — **cron-job.org, כל שעה**: כל משתתפת מקבלת trigger אחרי חצות לפי אזור-הזמן שלה (`participants.timezone`) |
| GET/POST | `/api/cron/send-triggers` | `Authorization: Bearer $CRON_SECRET` | טריגר בוקר — **cron-job.org, כל 15 דקות**: שולח לכל משתתפת ב-06:45 *לפי השעון המקומי שלה* (ישראל = 06:45 כמו תמיד) |
| GET/POST | `/api/cron/drip` | `Authorization: Bearer $CRON_SECRET` | שליחה בזמן אמת — cron-job.org, כל 5 דקות (כולל הודעות יעד, ראו למטה) |
| GET/POST | `/api/cron/health-check` | `Authorization: Bearer $CRON_SECRET` | בדיקת בריאות — **cron-job.org, כל 30 דקות**: מזהה נרשמות בלי תוכן/trigger/שליחה. כשיש תקלה: התראה ב-Make (`MAKE_ALERT_WEBHOOK_URL`, אופציונלי) + סטטוס 500 (כך ש-"Notify on failure" ב-cron-job.org מתריע גם בלי Make). הדוח בלי שם/טלפון |
| GET/POST | `/api/cron/mentor-alerts` | `Authorization: Bearer $CRON_SECRET` | התראה למנחה על נרשמת שלא לחצה 4 ימים רצופים — **cron-job.org, פעם ביום ב-09:00 (שעון ישראל)**. שולח ל-Make ל-webhook הרגיל (`MAKE_WEBHOOK_URL`) עם `kind:"mentor_notification"`; בלי `MAKE_WEBHOOK_URL` — לא עושה כלום. אותו רצף מתריע פעם אחת (`mentor_notifications`). סטטוס 500 אם שליחה נכשלה |
| POST | `/api/webhooks/questionnaire-completed` | `Authorization: Bearer $MAKE_WEBHOOK_SECRET` | Make מעביר מילוי שאלון: `{phone, questionnaireNumber, answers?, liveQuestion?}`. השבוע נקבע מטבלת `questionnaires` (מסך `/questionnaires`), ואם אין — מיום-התוכנית |
| POST | `/api/webhooks/live-question` | `Authorization: Bearer $MAKE_WEBHOOK_SECRET` | Make מעביר שאלה ללייב מהטופס הקבוע: `{phone, question}` (עד 2000 תווים) |
| POST | `/api/webhooks/participant-pdf` | `Authorization: Bearer $MAKE_WEBHOOK_SECRET` | Make מעלה PDF של תשובות שאלון (**multipart/form-data**): שדות `phone`, `questionnaireNumber` (מספר), `file` (PDF עד 4MB, נבדק ב-magic bytes). נשמר בבאקט פרטי `participant-files`; המנחה רואה בדף הנרשמת וקישור חתום ל-60 שניות |
| — | `/live-questions`, `/questionnaires` | Supabase Auth (מנחה) | מסך שאלות ללייב (סימון "נענתה"), וטבלת שאלון↔שבוע |
| POST | `/api/webhooks/goal-answer` | `Authorization: Bearer $MAKE_WEBHOOK_SECRET` | Make מעביר תשובת "יעד" מכל שגרת שאלון (טלפון+מספר שאלון+תשובה) — לא endpoint נשלח בפועל, רק מתזמן |
| GET/POST | `/video-submit` | — (ציבורי) | לינק להעלאת סרטון ע"י נרשם |
| — | `/participants`, `/content` | Supabase Auth (מנחה) | הדשבורד |

## Env vars נוספים (חדש — לא היו כאן קודם, הגיעו מ-server/)

בנוסף ל-`NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` הקיימים, האפליקציה
המאוחדת צריכה גם (כולם **בלי** `NEXT_PUBLIC_` — סודות server-only):

- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` — אותו פרויקט Supabase, מפתח service role.
- `MAKE_WEBHOOK_URL` — ה-webhook URL של Make.com (לא משתנה, זה ה-URL של Make עצמו).
- `MAKE_ALERT_WEBHOOK_URL` — (אופציונלי) webhook נפרד ב-Make להתראות תפעוליות לאלעד. סוד.
- התראות למנחה (קבלת קובץ התשובות ב-`/api/webhooks/participant-pdf` = מילוי שאלון; / 4 ימים בלי פעילות) נשלחות **לאותו `MAKE_WEBHOOK_URL`** כמו ההודעות, עם ה-JSON `{kind:"mentor_notification", event:"questionnaire_filled"|"inactive_4_days", participantName, weekNumber (השבוע הנוכחי בתוכנית), dayNumber, questionnaireNumber? + questionnaireWeek? (רק ב-questionnaire_filled: שבוע השאלון, לא בהכרח השבוע הנוכחי), mentor:{name,phone,email}|null}`. ב-Make מפצלים בפילטר לפי `kind` (`morning_trigger`/`session_message` → וואטסאפ לנרשמת; `mentor_notification` → מייל/וואטסאפ למנחה).
- `SIGNUP_WEBHOOK_SECRET`, `MAKE_WEBHOOK_SECRET`, `CRON_SECRET` — אפשר להשתמש באותם
  ערכים שהיו מוגדרים ב-Vercel project הישן (`server/`), כדי לא לצטרך לעדכן secrets
  בצד Make/cron-job.org — רק את ה-URL (host) צריך לעדכן שם, לא את הטוקנים.
- `PROGRAM_LENGTH_DAYS` — `448` (64 שבועות), כמו קודם.

---

דשבורד קריאה-בלבד למנחות. מתחבר ישירות ל-Supabase (לא דרך `server/`), עם auth
של Supabase (email+password) ו-RLS שמגביל גישה לקריאה בלבד (ראו
`server/migrations/0002_mentor_rls.sql`). ראו `hachamama-parenting-program/docs/2026-07-31-design.md`
§ "דשבורד מנחות" למפרט המקורי.

## הרצה בפיתוח

```bash
npm install
cp .env.example .env   # למלא NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```

שני הערכים נמצאים ב-Supabase Project Settings → API — **ה-anon key, לא ה-service role key**
(ה-service role עוקף RLS ולעולם לא צריך להגיע לדפדפן).

## בדיקות

```bash
npm test
```

## יצירת מנחה חדשה

אין ממשק הרשמה עצמית בכוונה (מתאים למספר קטן של מנחות מוכרות). לכל מנחה חדשה:

1. Supabase Dashboard → Authentication → Users → **Add user** (או Invite, שישלח אימייל
   לבחירת סיסמה). לרשום את ה-UUID שנוצר.
2. ב-SQL editor של אותו פרויקט:

```sql
insert into mentors (user_id, full_name) values ('<uuid מהשלב הקודם>', '<שם המנחה>');
```

בלי השורה הזו ב-`mentors`, המשתמשת יכולה להתחבר (Auth מצליח) אבל תראה טבלה ריקה —
ה-RLS policies (migration 0002) דורשות שורה תואמת ב-`mentors`.

## מסך תכנים (`/content`)

אותה כניסת מנחה משמשת גם לעריכת תכנים — לא רק לצפייה בנרשמים. גריד רציף של כל 448 הימים,
עריכת טקסט inline, פאנל צד להעלאת מדיה (drag-and-drop, נשמר ל-Supabase Storage bucket `media`).
דורש migration `0003_mentor_content_write.sql` (RLS write על content_days/messages + bucket policies).

## ניהול נרשמים (`/participants`)

מסך הנרשמים כולל גם הוספה/עריכה/מחיקה, לא רק צפייה — כולל הצמדת "מנחה אחראית"
(תגית ארגונית בלבד, לא מגבילה מי רואה מה — כל מנחה עדיין רואה את כל הנרשמים).
מחיקה חסומה אם לנרשם כבר יש היסטוריית הודעות/סרטונים — יש להשהות (`paused`) במקום.
דורש migration `0005_participant_management.sql`.

## פריסה ל-Vercel (חינמי, Hobby plan)

זהו כעת פרויקט Vercel **היחיד** של המערכת (ראו "זו האפליקציה המאוחדת" למעלה):

1. New Project → Import מ-GitHub → `eladsrdp/elads`.
2. **Root Directory:** `hachamama-parenting-program/mentor-dashboard`.
3. Framework Preset: Next.js (מזוהה אוטומטית).
4. Environment Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (אותם ערכים מ-`.env` המקומי — אלה מיועדים להיות ציבוריים, זה מה ש-`NEXT_PUBLIC_` מסמן)
   **וגם** את כל משתני הסביבה ברשימת "Env vars נוספים" למעלה.
5. Deploy.
6. לפני שמעדכנים את Make.com/cron-job.org לכתוב ל-URL החדש — לאמת ידנית שכל
   ה-endpoints שברשימה למעלה עובדים על הפריסה החדשה. ראו את צ'קליסט המעבר
   ב-`docs/plans/2026-08-05-unify-into-single-app-plan.md` (Task 9) לפני כל שינוי
   בהגדרות Make.com/cron-job.org — המערכת הקיימת שולחת הודעות אמיתיות ל-14 נרשמים.

## תוכן נערך בכל שעה — message_deliveries נוצרים lazily, לא ב-00:05 (2026-09-16)

`generate-daily` (00:05) יוצר **רק** את ה-`daily_trigger` של כל נרשם (כדי שכפתור הבוקר
יישלח). הוא **לא** יוצר `message_deliveries` יותר — אלה נוצרים lazily ע"י
`syncDeliveriesForTrigger` (`engine/jobs/delivery-sync.ts`), שמשווה בין ה-`messages`
שקיימות **עכשיו** ליום-התוכן לבין מה שכבר יש לו delivery, ומשלים את החסר. זה נקרא בשני
מקומות: (1) בכל לחיצה על כפתור הבוקר (`webhooks/make/button-click`), (2) בכל ריצת `drip`
עבור כל trigger שכבר נלחץ היום — כדי שגם תוכן שנוסף/נערך **אחרי** שהנרשם כבר לחץ יגיע
בלי לחיצה נוספת. המשמעות: אפשר לערוך/להוסיף הודעות בכל שעה במהלך היום, בלי תלות בזמן
ריצת ה-cron של חצות. תוקן בעקבות תקלת production (ראו vault, 2026-09-14) שבה תוכן שנוסף
אחרי 00:05 יצר trigger בלי אף delivery.

## מגבלות ידועות (בכוונה, ראו design doc)

- אין שיבוץ מנחה↔נרשם — כל מנחה רואה את כל הנרשמים.
- אין יכולת שליחה/פעולה מהדשבורד — read-only בלבד על נרשמים/הודעות/היסטוריה
  (עדכון: מנחות קיבלו בהמשך גישת read-write על תוכן ההודעות — ראו סעיף "מסך תכנים" למטה).
- אין מסך תשובות לשאלונים — Plan C (שאלונים עצמם: איך נשלחים/נאספים) לא נבנה עדיין,
  אין טבלת `forms`/`form_responses`. מה שכן נבנה (2026-09-06): `goal_messages` — מקבל
  רק את תשובת "יעד" (טלפון+מספר שאלון+טקסט) דרך `/api/webhooks/goal-answer`, ומתזמן
  `scheduled_for` (14:00 בתאריך המחושב, ראו `calculateGoalMessageSendDate`). **השליחה
  בפועל נעשית ע"י `drip.ts`** (לא cron נפרד) — בדיוק כמו message_deliveries רגילים:
  רק כשיש חלון-session פתוח, ובסדר כרונולוגי משולב עם שאר הודעות אותו יום. אם המשתתף
  טרם לחץ על כפתור הבוקר עד 14:00, ההודעה ממתינה ונשלחת ברצף כשהוא סוף-סוף לוחץ.
  ראו `server/migrations/0008_goal_messages.sql`.
- בלי component/E2E tests — רק unit tests ללוגיקה הטהורה (`src/lib/*.test.ts`). כיסוי
  התואם לעומק הבדיקות הקיים ב-`server/`.

## אזורי זמן (לכל משתתפת)

לכל משתתפת יש `participants.timezone` (IANA, ברירת מחדל `Asia/Jerusalem`; מיגרציה 0010).
`calendar_date` של ה-trigger ו-`day1_date` הם תאריכים **מקומיים** שלה, ולכן:

- `generate-daily` מחשב "היום" פר-משתתפת, ולכן חייב לרוץ בתדירות גבוהה (כל שעה, cron-job.org).
- `send-triggers` שולח כשהשעה המקומית ≥ 06:45 *והתאריך המקומי = calendar_date* (כל 15 דקות).
- `scheduled_for` של כל הודעה והודעת-יעד (14:00) מחושבים לפי אזור-הזמן שלה — `drip` לא השתנה, הוא משווה instants.
- משתתפת חדשה בחו"ל: בחרו אזור בטופס "נרשם חדש", או שלחו `timezone` ב-`POST /api/webhooks/signup`.
- `vercel.json` עדיין מריץ `generate-daily` פעם ביום (לא מזיק — אידמפוטנטי); אפשר להסירו אחרי שה-job השעתי ב-cron-job.org פעיל.

---

## Cloudflare (ניסוי / חלופה ל-Vercel + cron-job.org)

האפליקציה נבנית ל-Cloudflare Workers דרך `@opennextjs/cloudflare`. `worker.ts` הוא נקודת הכניסה: האפליקציה + `scheduled()` שמריץ את ה-crons בתוך ה-Worker (במקום cron-job.org).

**בטיחות:** `wrangler.jsonc` בכוונה בלי `triggers.crons` ובלי `MAKE_WEBHOOK_URL`. אותו Supabase ואותו Make כמו הפרודקשן ב-Vercel — הפעלת crons ב-Cloudflare *ובו-זמנית* ב-cron-job.org תשלח הודעות כפולות לנרשמות.

### פריסה ראשונה (בטרמינל, פעם אחת)
```powershell
cd hachamama-parenting-program/mentor-dashboard
npx wrangler login
# ערכי ה-NEXT_PUBLIC מוטמעים ב-build. לשים ב-.env.local (לא נכנס ל-git):
#   NEXT_PUBLIC_SUPABASE_URL=...   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
npm run cf:build
# סודות (כל אחד מבקש את הערך בהקלדה; לא נשמרים בקבצים):
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_KEY
npx wrangler secret put SIGNUP_WEBHOOK_SECRET
npx wrangler secret put MAKE_WEBHOOK_SECRET
npx wrangler secret put CRON_SECRET
npx wrangler secret put PROGRAM_LENGTH_DAYS      # 448
npm run cf:deploy
```
בלי `MAKE_WEBHOOK_URL` — ה-Worker לא שולח כלום ל-Make (בטוח לניסוי).
אחרי הפריסה: ב-Supabase → Auth → URL Configuration להוסיף את כתובת ה-Worker ל-Redirect URLs.

### Cutover (רק אחרי אישור): מעבר מ-Vercel + cron-job.org
1. לכבות את כל ה-jobs ב-cron-job.org (ואת ה-cron ב-`vercel.json`).
2. `npx wrangler secret put MAKE_WEBHOOK_URL` (ו-`MAKE_ALERT_WEBHOOK_URL` אם בשימוש).
3. להוסיף ל-`wrangler.jsonc`: `"triggers": { "crons": ["*/5 * * * *", "*/15 * * * *", "0 * * * *", "30 6 * * *"] }` ולהריץ `npm run cf:deploy`. (מיפוי cron→route ב-`worker.ts`; הביטויים חייבים להיות זהים.)
4. לעדכן ב-Make את כתובות ה-webhooks (`questionnaire-completed`, `live-question`, `participant-pdf`, ...) לכתובת החדשה.
5. מומלץ Workers Paid ($5/חודש): ה-crons מבצעים הרבה קריאות Supabase והמגבלות ב-Free נמוכות.

### העברה לחשבון הלקוחה
אותה פריסה בחשבון שלה: `wrangler login` עם חשבונה (או `CLOUDFLARE_ACCOUNT_ID` + API token ייעודי), ליצור את הסודות מחדש, `cf:deploy`, דומיין מותאם, ואז cutover כמו למעלה.

בדיקה מקומית: `npm run cf:preview` (דורש `.dev.vars`, ראו `.dev.vars.example`); cron ידנית: `npx wrangler dev --test-scheduled` ואז `curl "http://localhost:8787/__scheduled?cron=*/5+*+*+*+*"`.
