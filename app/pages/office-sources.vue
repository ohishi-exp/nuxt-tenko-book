<script setup lang="ts">
import { describeListFailure } from '@ohishi-exp/dtako-kit'
import {
  buildSourceTables,
  describeSaveFailure,
  planSave,
  unsetCountLabel,
  type SourceRow,
  type SourceTables,
} from '~/utils/office-sources'

// 営業所の対応表 (一番星の部門・デジタコの営業所 → 点呼の営業所)
const api = useTenkoBookApi()

const tables = ref<SourceTables | null>(null)
const loading = ref(false)
const error = ref('')

type RowStatus = { state: 'saving' } | { state: 'saved' } | { state: 'error', message: string }
const status = reactive<Record<string, RowStatus>>({})

/** 行の失敗の文言 (失敗していなければ空) */
function statusMessage(key: string): string {
  const s = status[key]
  return s?.state === 'error' ? s.message : ''
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    tables.value = buildSourceTables(await api.officeSources())
  }
  catch (e) {
    tables.value = null
    error.value = describeListFailure(e, '「再読み込み」を押してください')
  }
  finally {
    loading.value = false
  }
}
onMounted(load)

async function choose(row: SourceRow, next: string) {
  const action = planSave(row.officeId, next)
  if (!action) return
  const prev = row.officeId
  row.officeId = next
  status[row.key] = { state: 'saving' }
  try {
    if (action.kind === 'put') await api.putOfficeSource(row.source, row.code, action.officeId)
    else await api.deleteOfficeSource(row.source, row.code)
    status[row.key] = { state: 'saved' }
  }
  catch (e) {
    row.officeId = prev
    status[row.key] = { state: 'error', message: describeSaveFailure(e) }
  }
}

const sections = computed(() => {
  const t = tables.value
  if (!t) return []
  return [
    { key: 'ichiban', title: '一番星の部門', rows: t.ichiban, unavailable: !t.ichibanOk },
    { key: 'dtako', title: 'デジタコの営業所', rows: t.dtako, unavailable: false },
  ]
})

const th = 'border border-(--ui-border) px-2 py-1 text-left whitespace-nowrap'
const td = 'border border-(--ui-border) px-2 py-1 whitespace-nowrap'
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="space-y-1">
        <ULink to="/" class="text-sm text-(--ui-text-muted) underline">← 点呼簿へ戻る</ULink>
        <h1 class="text-xl font-bold">営業所の対応表</h1>
        <p class="text-sm text-(--ui-text-muted)">一番星の部門とデジタコの営業所が、どの点呼の営業所に当たるかを選びます。</p>
        <p class="text-sm text-(--ui-text-muted)">点呼簿の車両は、直近の運行のデジタコの営業所をここで点呼の営業所に対応させて、営業所の表に入ります。</p>
      </div>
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

    <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />

    <p v-else-if="loading && !tables" class="text-(--ui-text-muted)">読み込み中…</p>

    <template v-else-if="tables">
      <section v-for="s in sections" :key="s.key" class="space-y-2">
        <div class="flex flex-wrap items-baseline gap-x-3">
          <h2 class="text-lg font-bold">{{ s.title }}</h2>
          <span v-if="!s.unavailable && unsetCountLabel(s.rows)" class="text-sm text-(--ui-warning)">{{ unsetCountLabel(s.rows) }}</span>
        </div>
        <UAlert
          v-if="s.unavailable"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          title="一番星に接続できませんでした"
        />
        <p v-else-if="s.rows.length === 0" class="text-(--ui-text-muted)">ありません</p>
        <div v-else class="overflow-x-auto">
          <table class="min-w-full border-collapse bg-(--ui-bg) text-sm">
            <thead>
              <tr>
                <th :class="th">コード</th>
                <th :class="th">名前</th>
                <th :class="th">営業所</th>
                <th :class="th" />
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in s.rows" :key="row.key">
                <td :class="td">{{ row.code }}</td>
                <td :class="td">{{ row.name }}</td>
                <td :class="td">
                  <USelect
                    :model-value="row.officeId"
                    :items="tables.options"
                    :disabled="status[row.key]?.state === 'saving'"
                    :aria-label="`${row.name} の営業所`"
                    class="min-w-56"
                    @update:model-value="(v) => choose(row, String(v))"
                  />
                </td>
                <td :class="td">
                  <span v-if="status[row.key]?.state === 'saving'" class="text-(--ui-text-muted)">保存中…</span>
                  <span v-else-if="status[row.key]?.state === 'saved'" class="text-(--ui-success)">保存しました</span>
                  <span v-else-if="status[row.key]?.state === 'error'" class="text-(--ui-error)">
                    {{ statusMessage(row.key) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
