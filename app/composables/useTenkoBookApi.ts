import { useAuth } from '@ippoan/auth-client'
import { createAuthedFetcher, createTenkoBookApi } from '~/utils/tenko-book-api'

/** 画面用の API (/api/proxy 経由で rust-tenko-book-worker)。Bearer を載せ、401 で /login へ戻す */
export function useTenkoBookApi() {
  const { token, clearAuth } = useAuth()
  return createTenkoBookApi(createAuthedFetcher({
    token: () => token.value,
    clearAuth,
    toLogin: () => navigateTo('/login'),
    request: (url, options) => $fetch(url, options),
  }))
}
