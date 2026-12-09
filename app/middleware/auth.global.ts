import { authMiddleware } from '@ippoan/auth-client'

// 全画面ログイン必須 (運行管理者かどうかは back の /api/tenko-book/* が判定し、layouts/default.vue が「開けません」を出す)
export default defineNuxtRouteMiddleware(
  authMiddleware({ publicPaths: ['/login', '/auth/callback'] }),
)
