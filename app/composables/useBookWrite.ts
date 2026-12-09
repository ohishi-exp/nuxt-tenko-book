import { useAuth } from '@ippoan/auth-client'
import { LINK_ERROR_MESSAGES, changedByName, linkErrorMessage } from '~/utils/tenko-links'

/**
 * 点呼簿の書き込み (点呼を手で借りる・場所の登録・手書き) の保存で共通の部分。
 * 変えた人の名前はヘッダーの利用者名と同じもの。失敗の文言は 403 / 400 を日本語に (`linkErrorMessage`)
 */
export function useBookWrite() {
  const { username } = useAuth()
  const saving = ref(false)
  const error = ref('')

  /** post に変えた人の名前を渡して保存する。できたら post の結果 (失敗は null で、文言は error に) */
  async function run<T>(post: (changedBy: string) => Promise<T>): Promise<{ value: T } | null> {
    const name = changedByName(username.value)
    if (!name) {
      error.value = LINK_ERROR_MESSAGES.invalid_changed_by_name!
      return null
    }
    saving.value = true
    error.value = ''
    try {
      return { value: await post(name) }
    }
    catch (e) {
      error.value = linkErrorMessage(e)
      return null
    }
    finally {
      saving.value = false
    }
  }

  return { saving, error, run }
}
