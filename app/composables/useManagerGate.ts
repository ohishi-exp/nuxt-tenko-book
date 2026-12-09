import { useAuth } from '@ippoan/auth-client'
import { NOT_MANAGER_DENIAL, managerDenial, type ManagerDenial } from '~/utils/manager-gate'

/** 開けないときの文 (null なら開ける)。どの画面・どの口の 403 `not_manager` からも同じ 1 つを見る */
export function useManagerDenial() {
  return useState<ManagerDenial | null>('manager-denial', () => null)
}

/** 403 `not_manager` が返ったとき (`useTenkoBookApi` が呼ぶ)。`/me` の詳しい文が先にあればそれを残す */
export function markNotManager() {
  const denial = useManagerDenial()
  denial.value ??= NOT_MANAGER_DENIAL
}

/**
 * 画面の入口 (layouts/default.vue) で `/me` を 1 回読み、運行管理者でなければ中身を出さない。
 * ログインが変われば (token が変われば) 読み直す
 */
export function useManagerGate() {
  const { token } = useAuth()
  const denial = useManagerDenial()
  /** どの token で読み終えたか (読み終えるまで中身を出さない) */
  const checkedFor = useState<string | null | undefined>('manager-checked-for', () => undefined)
  const checked = computed(() => checkedFor.value !== undefined && checkedFor.value === (token.value ?? null))
  const api = useTenkoBookApi()

  async function check() {
    const current = token.value ?? null
    if (checkedFor.value === current) return
    denial.value = null
    try {
      const d = managerDenial(await api.me())
      if (d) denial.value = d
    }
    catch {
      // /me が読めないときは各画面の取得に任せる (403 not_manager なら markNotManager が出す)
    }
    finally {
      checkedFor.value = current
    }
  }

  watch(token, check)
  onMounted(check)

  return { denial, checked }
}
