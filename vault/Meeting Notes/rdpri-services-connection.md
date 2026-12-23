# RDPRI Services Connection

## Overview
חיבור המחשב לשני שירותים של RDPRI: ה-GitHub הארגוני (`rdp-team`, מאגר הפיילוט `rdp-project-management`) ושרת ה-MCP לפיתוח Priority (`rdpri-priority-dev`, ברמת המשתמש, OAuth בדפדפן). שני החיבורים פעילים. סקילי Priority של הצוות מותקנים מקומית ב-`~/.claude/skills`.

## Open Questions
- לרענן את הסקילים המקומיים כשגרסת הידע בשרת משתנה (הותקנה 1.3.37); השוואה לפי `skill_manifest`.
- `rdp-priority-app` הותקן מ-branch שלא מוזג; לעדכן אחרי ה-merge.
- פרויקט ה-GRV של עוז לא נמצא ב-`rdp-team`; לברר איתו את שם המאגר.

## Session Log

### 2026-12-23 — חיבור GitHub ארגוני ושרת Priority [shipped]
- **What was done:** הורץ `gh auth setup-git` ונקרא `STATUS.md` ממאגר הפיילוט. הושלמה הזדהות מול `rdpri-priority-dev`. הכלים `get_knowledge_status` ו-`get_work_method` ענו; גרסת הידע 1.3.37.
- **Decisions:** נעשה שימוש במחבר הקיים, בלי להוסיף מחבר חדש.
- **Notes / Caveats:** `claude mcp login` דורש טרמינל אינטראקטיבי. ה-CLI הותקן מתוך אפליקציית הדסקטופ, ולכן `claude` לא מוכר בטרמינל רגיל; ההתקנה בפועל נמצאת תחת `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\npm\claude.cmd`. אחרי ההזדהות צריך `/mcp` ואז Reload servers. חלון ההזדהות מוגבל בזמן.
- **Related:** [[make-mcp-connection]], [[repo-github-migration]]

### 2026-12-23 — התקנת סקילי Priority [shipped]
- **What was done:** הותקנו ברמת המשתמש 30 סקילים מה-MCP (`priority-*`, 103 קבצים, אומתו ב-SHA-256 מול המניפסט) ו-5 סקילים מ-`rdp-team/rdp-ai-skills` (`rdp-priority-app`, `-odata`, `-writes`, `-dictionary`, `-tasks`) מה-branch `feat/rdp-priority-app-standard`, commit 18bdb49.
- **Decisions:** התקנה ברמת המשתמש כדי שיהיו זמינים בכל פרויקט; קידומת `priority-` מונעת התנגשות עם `code-review` המובנה.
- **Notes / Caveats:** ה-guard של Priority (hooks) לא הותקן. Python לא מותקן, ולכן סקריפטי ה-Python שבסקילים לא ירוצו כרגע.
- **Related:** [[skills-dev]], [[personal-design-skill]]
