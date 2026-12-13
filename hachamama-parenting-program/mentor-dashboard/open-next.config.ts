import { defineCloudflareConfig } from '@opennextjs/cloudflare'

// קונפיג בסיסי: בלי cache מצטבר (האפליקציה דינמית, כל הדפים מאחורי התחברות).
export default defineCloudflareConfig()
