import type { Ref } from 'vue'
import {
  OFFICE_STORAGE_KEY,
  officeOptions,
  officeQuery,
  queryOffice,
  resolveOffice,
} from '~/utils/office-filter'
import type { VehicleBook } from '~/utils/tenko-book-table'

function readStored(): string | null {
  try {
    return localStorage.getItem(OFFICE_STORAGE_KEY)
  }
  catch {
    return null
  }
}

function writeStored(office: string) {
  try {
    localStorage.setItem(OFFICE_STORAGE_KEY, office)
  }
  catch {
    // 覚えられなくても query には残る
  }
}

/**
 * 点呼簿・運行の確認の営業所の選択。URL の `?office=` に持ち、最後に選んだものを localStorage にも覚える
 * (query が無いときに使う)
 */
export function useOfficeFilter(book: Ref<VehicleBook | null>) {
  const route = useRoute()
  const router = useRouter()
  const options = computed(() => officeOptions(book.value))
  const stored = ref(readStored())
  const office = computed({
    get: () => resolveOffice(queryOffice(route.query.office), stored.value, options.value),
    set: (v: string) => {
      stored.value = v
      writeStored(v)
      router.replace({ query: { ...route.query, office: officeQuery(v) } })
    },
  })
  return { office, options }
}
