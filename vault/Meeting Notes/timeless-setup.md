# Timeless Setup

## Overview
התקנת Timeless (הקלטה ותמלול של פגישות) על Windows וחיבורו ל-Claude Code דרך ה-CLI ‏`timeless`. האפליקציה מותקנת ב-`%LOCALAPPDATA%\Programs\Timeless`, ההגדרות ב-`~/.config/timeless/config.yaml`, והסקיל ב-`~/.claude/skills/timeless`. החיבור פעיל: פגישות ותמלולים נגישים מהסוכן.

## Open Questions
- `claude` בטרמינל לא מחובר לחשבון וגם לא נגיש מחוץ לאפליקציית Claude; נדרש רק אם רוצים אוטומציות (playbooks) של Timeless.
- `timeless app ready` מחזיר `app_installed: false` ב-Windows גם כשהאפליקציה פועלת ומחוברת. הסיבה לא ידועה.
- הקלטה מקומית ב-Windows לא נבדקה.
- `meetings upcoming` החזיר 0 פגישות; לא נבדק אם היומן מחובר.

## Session Log

### 2026-12-24 — התקנה וחיבור ל-Claude Code [shipped]
- **What was done:** הותקן Timeless 3.1.22 (CLI ‏1.0.4) לפי `docs.timeless.day/cli/agent-install.md`, אחרי אימות SHA-256 וחתימה דיגיטלית (SUPERPOWER LTD). ה-CLI נוסף ל-PATH של המשתמש, ה-harness הוגדר `claude-code` והסקיל הותקן. אומתו כניסה לחשבון וגישה לתמלול.
- **Decisions:** הגדרת הבוט הייתה כבר `JOIN_ALL_EVENTS` ולא שונתה. לא נוצרו אוטומציות. ניסיון ההקלטה שבהוראות מיועד ל-macOS בלבד ולכן דולג.
- **Notes / Caveats:** הכניסה הראשונה נכשלה ("log-in failed"). היא הצליחה אחרי הפעלה מחדש של האפליקציה מהטרמינל במקום מתוך Claude; הסיבה לא הוכחה. החשבון בתוכנית עם מכסות API ומגבלות הקלטה. ההקלטות נשמרות בענן של Timeless, לכן יש ליידע משתתפים.
- **Related:** [[rdpri-services-connection]], [[env-config]], [[make-mcp-connection]]
