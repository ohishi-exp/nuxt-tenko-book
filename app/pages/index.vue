<script setup lang="ts">
import { describeListFailure } from '@ohishi-exp/dtako-kit'
import { EMPTY, buildBookTable, shiftDate, yesterdayJst, type BookTable, type TenkoCell } from '~/utils/tenko-book-table'

// 1 日分の点呼簿 (点呼記録 → 1 乗務員 1 行)。デジタコの出庫・帰庫は次の段で足す
const api = useTenkoBookApi()

const date = ref(yesterdayJst(new Date()))
const table = ref<BookTable | null>(null)
const loading = ref(false)
const error = ref('')

let seq = 0
async function load() {
  const mySeq = ++seq
  loading.value = true
  error.value = ''
  try {
    const records = await api.dayRecords(date.value)
    if (mySeq !== seq) return
    table.value = buildBookTable(records)
  }
  catch (e) {
    if (mySeq !== seq) return
    table.value = null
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

const cells = computed(() => {
  const cols: { key: 'pre' | 'post' | 'normal', label: string }[] = [
    { key: 'pre', label: '乗務前点呼' },
    { key: 'post', label: '乗務後点呼' },
  ]
  if (table.value?.hasNormal) cols.push({ key: 'normal', label: '点呼 (区別なし)' })
  return cols
})

const fields: { key: keyof TenkoCell, label: string }[] = [
  { key: 'time', label: '時刻' },
  { key: 'method', label: '方法' },
  { key: 'alcohol', label: 'アルコール' },
  { key: 'manager', label: '点呼者' },
]
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-xl font-bold">点呼簿</h1>
      <div class="flex flex-wrap items-center gap-2">
        <UButton label="前日" icon="i-lucide-chevron-left" color="neutral" variant="outline" :disabled="loading || !date" @click="move(-1)" />
        <UInput v-model="date" type="date" aria-label="日付" />
        <UButton label="翌日" trailing-icon="i-lucide-chevron-right" color="neutral" variant="outline" :disabled="loading || !date" @click="move(1)" />
        <UButton
          label="再読み込み"
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="outline"
          :loading="loading"
          :disabled="loading"
          @click="load"
        />
      </div>
    </div>

    <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />

    <p v-else-if="loading && !table" class="text-(--ui-text-muted)">読み込み中…</p>

    <p v-else-if="table && table.rows.length === 0" class="text-(--ui-text-muted)">
      この日の点呼記録はありません
    </p>

    <div v-else-if="table" class="overflow-x-auto">
      <table class="min-w-full border-collapse text-sm">
        <thead>
          <tr>
            <th rowspan="2" class="border border-(--ui-border) px-2 py-1 text-left whitespace-nowrap">乗務員</th>
            <th
              v-for="c in cells"
              :key="c.key"
              :colspan="fields.length"
              class="border border-(--ui-border) px-2 py-1 text-center whitespace-nowrap"
            >
              {{ c.label }}
            </th>
          </tr>
          <tr>
            <template v-for="c in cells" :key="c.key">
              <th
                v-for="f in fields"
                :key="f.key"
                class="border border-(--ui-border) px-2 py-1 text-left font-normal text-(--ui-text-muted) whitespace-nowrap"
              >
                {{ f.label }}
              </th>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in table.rows" :key="row.employee_id">
            <td class="border border-(--ui-border) px-2 py-1 whitespace-nowrap">{{ row.employee_name }}</td>
            <template v-for="c in cells" :key="c.key">
              <td
                v-for="f in fields"
                :key="f.key"
                class="border border-(--ui-border) px-2 py-1 whitespace-nowrap"
              >
                {{ row[c.key]?.[f.key] ?? EMPTY }}
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
