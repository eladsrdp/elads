# RDPRI Services Connection

## Overview
חיבור המחשב לשני שירותים של RDPRI: ה-GitHub הארגוני (`rdp-team`, מאגר הפיילוט `rdp-project-management`) ושרת ה-MCP לפיתוח Priority (`rdpri-priority-dev`, ברמת המשתמש, OAuth בדפדפן). שני החיבורים פעילים.

## Open Questions
- none

## Session Log

### 2026-12-23 — חיבור GitHub ארגוני ושרת Priority [shipped]
- **What was done:** הורץ `gh auth setup-git` ונקרא `STATUS.md` ממאגר הפיילוט. הושלמה הזדהות מול `rdpri-priority-dev`. הכלים `get_knowledge_status` ו-`get_work_method` ענו; גרסת הידע 1.3.37.
- **Decisions:** נעשה שימוש במחבר הקיים, בלי להוסיף מחבר חדש.
- **Notes / Caveats:** `claude mcp login` דורש טרמינל אינטראקטיבי. ה-CLI הותקן מתוך אפליקציית הדסקטופ, ולכן `claude` לא מוכר בטרמינל רגיל; ההתקנה בפועל נמצאת תחת `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\npm\claude.cmd`. אחרי ההזדהות צריך `/mcp` ואז Reload servers. חלון ההזדהות מוגבל בזמן.
- **Related:** [[make-mcp-connection]], [[repo-github-migration]]
