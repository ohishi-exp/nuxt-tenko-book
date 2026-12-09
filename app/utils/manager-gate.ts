// 点呼簿を開けるのは運行管理者だけ (LINE WORKS でログインし社員に結び付いた人の役割が manager / admin、
// またはログインの役割が admin / manager)。判定は worker の `/me` の `allowed` と各口の 403 `not_manager`。
// ここは「開けない」ときに出す文の組み立てだけ (表示は layouts/default.vue)。

import type { Me } from './tenko-book-api'

export const NOT_MANAGER_TITLE = '点呼簿を開けるのは運行管理者だけです'

/** 開けないときに出す文 */
export interface ManagerDenial {
  title: string
  /** 開けない理由 */
  detail: string
  /** ログアウトして LINE WORKS でログインし直す案内を出すか (社員に結び付いていないとき) */
  showLogout: boolean
}

export const LOGOUT_HINT = 'ログアウトしてから、LINE WORKS でログインし直してください。'

/** `/me` の結果 → 開けないときの文 (開けるなら null。`allowed` が無い古い worker も開けるとみなす) */
export function managerDenial(me: Me): ManagerDenial | null {
  if (me.allowed !== false) return null
  if (!me.employee) {
    return {
      title: NOT_MANAGER_TITLE,
      detail: `LINE WORKS でログインし、社員に結び付いている運行管理者だけが開けます (いまのログイン: ${me.email})`,
      showLogout: true,
    }
  }
  return {
    title: NOT_MANAGER_TITLE,
    detail: `${me.employee.name}さんには運行管理者の権限がありません`,
    showLogout: false,
  }
}

/** `/me` を読む前に、ほかの口が 403 `not_manager` を返したときの文 */
export const NOT_MANAGER_DENIAL: ManagerDenial = {
  title: NOT_MANAGER_TITLE,
  detail: 'いまのログインには運行管理者の権限がありません',
  showLogout: true,
}
