import { useAuth } from '@ippoan/auth-client'
import { createAuthedFetcher, createTenkoBookApi } from '~/utils/tenko-book-api'

/** 画面用の API (/api/proxy 経由で rust-tenko-book-worker)。Bearer を載せ、401 で /login へ戻す。403 `not_manager` は「開けません」を出す */
export function useTenkoBookApi() {
  const { token, clearAuth } = useAuth()
  return createTenkoBookApi(createAuthedFetcher({
    token: () => token.value,
    clearAuth,
    toLogin: () => navigateTo('/login'),
    onNotManager: markNotManager,
    request: (url, options) => $fetch(url, options),
  }))
}
