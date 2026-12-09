import { useAuth } from '@ippoan/auth-client'
import { LINK_ERROR_MESSAGES, changedByName, linkBody, linkErrorMessage } from '~/utils/tenko-links'
import type { BookSlot } from '~/utils/tenko-book-table'

/**
 * 点呼簿の欄に点呼を手で借りる / やめるの保存 (借りるモーダル・履歴モーダルで共通)。
 * 変えた人の名前はヘッダーの利用者名と同じもの
 */
export function useTenkoLinkSave() {
  const api = useTenkoBookApi()
  const { username } = useAuth()
  const saving = ref(false)
  const error = ref('')

  /** 保存できたら true (失敗の文言は error に) */
  async function save(slot: BookSlot, date: string, tenkoRecordId: string | null, reason: string): Promise<boolean> {
    const name = changedByName(username.value)
    if (!name) {
      error.value = LINK_ERROR_MESSAGES.invalid_changed_by_name!
      return false
    }
    saving.value = true
    error.value = ''
    try {
      await api.postTenkoLink(linkBody(slot, date, tenkoRecordId, reason, name))
      return true
    }
    catch (e) {
      error.value = linkErrorMessage(e)
      return false
    }
    finally {
      saving.value = false
    }
  }

  return { saving, error, save }
}
