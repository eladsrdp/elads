// hachamama-parenting-program/mentor-dashboard/src/components/dashboard-header.tsx
// תפריט צד משותף לכל מסכי המנחות (בעברית — בצד ימין). בנייד הוא הופך לפס עליון.
// שם הקובץ/הקומפוננטה נשמר (DashboardHeader) כדי שכל הדפים ימשיכו לעבוד בלי שינוי.
import Link from 'next/link'
import { signOut } from '@/app/login/actions'
import { BRAND, LOGO_URL, FONT_FAMILY } from '@/lib/brand'

const NAV_ITEMS = [
  { key: 'dashboard', href: '/dashboard', label: 'דשבורד', icon: '🏠' },
  { key: 'participants', href: '/participants', label: 'נרשמים', icon: '👥' },
  { key: 'activity', href: '/activity', label: 'פעילות', icon: '📊' },
  { key: 'content', href: '/content', label: 'תכנים', icon: '📚' },
  { key: 'live', href: '/live-questions', label: 'שאלות ללייב', icon: '🎤' },
  { key: 'questionnaires', href: '/questionnaires', label: 'שאלונים', icon: '📝' },
  { key: 'mentors', href: '/mentors', label: 'מנחות', icon: '👩‍🏫' },
  { key: 'logs', href: '/logs', label: 'לוגים', icon: '🧾' },
] as const

const SIDEBAR_WIDTH = 230

// הרווח לתוכן מוגדר כאן כדי שלא יהיה צורך לגעת בכל דף בנפרד.
const CSS = `
body:has(.hm-sidebar) { padding-inline-start: ${SIDEBAR_WIDTH}px; }
.hm-sidebar { position: fixed; inset-block: 0; inset-inline-start: 0; width: ${SIDEBAR_WIDTH}px; box-sizing: border-box;
  display: flex; flex-direction: column; gap: 4px; padding: 20px 14px; background: ${BRAND.white};
  border-inline-end: 1px solid ${BRAND.border}; overflow-y: auto; z-index: 10; }
.hm-nav-link { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px;
  color: ${BRAND.greenMuted}; text-decoration: none; font-size: 15px; }
.hm-nav-link:hover { background: ${BRAND.paper}; }
.hm-nav-link[aria-current="page"] { background: ${BRAND.paper}; color: ${BRAND.greenDark}; font-weight: 600; }
.hm-nav-icon { width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 8px; background: ${BRAND.paper}; font-size: 15px; }
@media (max-width: 860px) {
  body:has(.hm-sidebar) { padding-inline-start: 0; }
  .hm-sidebar { position: static; width: auto; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 6px;
    border-inline-end: 0; border-bottom: 3px solid ${BRAND.greenDark}; margin-bottom: 16px; }
  .hm-sidebar .hm-spacer { display: none; }
}
`

export function DashboardHeader({ active }: { active: 'dashboard' | 'participants' | 'activity' | 'content' | 'live' | 'questionnaires' | 'mentors' | 'logs' }) {
  return (
    <>
      <style>{CSS}</style>
      <aside className="hm-sidebar" style={{ fontFamily: FONT_FAMILY }}>
        <div style={{ padding: '0 6px 16px' }}>
          <img src={LOGO_URL} alt="החממה" style={{ height: 40 }} />
          <div style={{ color: BRAND.greenMuted, fontSize: 12, marginTop: 6 }}>דשבורד מנחות</div>
        </div>
        <nav style={{ display: 'contents' }} aria-label="ניווט ראשי">
          {NAV_ITEMS.map((item) => (
            <Link key={item.key} href={item.href} className="hm-nav-link" aria-current={active === item.key ? 'page' : undefined}>
              <span className="hm-nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hm-spacer" style={{ flex: 1 }} />
        <form action={signOut}>
          <button
            type="submit"
            style={{
              width: '100%',
              padding: '10px 12px',
              border: `1px solid ${BRAND.border}`,
              borderRadius: 10,
              background: BRAND.white,
              color: BRAND.greenDark,
              cursor: 'pointer',
              fontSize: 14,
            }}
          >
            התנתקות
          </button>
        </form>
      </aside>
    </>
  )
}
