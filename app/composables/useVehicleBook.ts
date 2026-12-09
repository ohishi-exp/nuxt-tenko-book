import { describeListFailure } from '@ohishi-exp/dtako-kit'
import { shiftDate, yesterdayJst, type VehicleBook } from '~/utils/tenko-book-table'

/**
 * 点呼簿・運行の確認で共通の「日付を選んで 1 日分の `/vehicle-book` を取る」部分。
 * 日付を変えると取り直す (古い応答は捨てる)
 */
export function useVehicleBook() {
  const api = useTenkoBookApi()

  const date = ref(yesterdayJst(new Date()))
  const book = ref<VehicleBook | null>(null)
  const loading = ref(false)
  const error = ref('')

  let seq = 0
  async function load() {
    const mySeq = ++seq
    const day = date.value
    loading.value = true
    error.value = ''
    try {
      const res = await api.vehicleBook(day)
      if (mySeq !== seq) return
      book.value = res
    }
    catch (e) {
      if (mySeq !== seq) return
      book.value = null
      error.value = describeListFailure(e, '「再読み込み」を押してください')
    }
    finally {
      if (mySeq === seq) loading.value = false
    }
  }

  function move(days: number) {
    date.value = shiftDate(date.value, days)
  }

  watch(date, (v) => {
    if (v) load()
  })
  onMounted(load)

  return { date, book, loading, error, load, move }
}
