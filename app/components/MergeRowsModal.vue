<script setup lang="ts">
import { HISTORY_FAILED, linkErrorMessage } from '~/utils/tenko-links'
import { mergeBodies, mergeHistoryItems, mergeUnkoNos, type MergeHistoryItem } from '~/utils/tenko-book-entries'
import { mergeRowKey, type MergeAction } from '~/utils/tenko-book-table'

// 運行状況の ※ から「前の行とまとめる / 次の行とまとめる / 分ける」(理由は任意) と、その運行のまとめる・分けるの履歴
const props = defineProps<{
  title: string
  /** 選べること (無ければ閉じている) */
  actions: MergeAction[]
  date: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** まとめる / 分けるを保存できた (点呼簿を読み直す) */
  saved: []
}>()

const api = useTenkoBookApi()
const { saving, error, run } = useBookWrite()
const items = ref<MergeHistoryItem[]>([])
const loading = ref(false)
const loadError = ref('')
const reason = ref('')

let seq = 0
async function load() {
  const unkoNos = mergeUnkoNos(props.actions)
  if (!unkoNos.length) return
  const mySeq = ++seq
  loading.value = true
  loadError.value = ''
  items.value = []
  try {
    const histories = await Promise.all(unkoNos.map(async unkoNo => ({
      unkoNo,
      entries: await api.entries(props.date, mergeRowKey(unkoNo), 'status', ''),
    })))
    if (mySeq === seq) items.value = mergeHistoryItems(histories)
  }
  catch (e) {
    if (mySeq === seq) loadError.value = linkErrorMessage(e, HISTORY_FAILED)
  }
  finally {
    if (mySeq === seq) loading.value = false
  }
}

watch(open, (v) => {
  if (!v) return
  reason.value = ''
  error.value = ''
  load()
})

async function save(action: MergeAction) {
  if (saving.value) return
  const done = await run(async (name) => {
    for (const body of mergeBodies(action, props.date, reason.value, name)) await api.postEntry(body)
  })
  if (done) {
    open.value = false
    emit('saved')
  }
}

const columns: { key: keyof MergeHistoryItem, label: string }[] = [
  { key: 'changedAt', label: '日時' },
  { key: 'changedBy', label: '変えた人' },
  { key: 'unkoNo', label: '運行NO' },
  { key: 'action', label: '操作' },
  { key: 'reason', label: '理由' },
]
const cell = 'border border-(--ui-border) px-2 py-1 text-left'
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="同じ乗務員・同じ車両のデジタコの運行を 1 行にまとめる / 分ける操作と、その履歴 (新しい順)"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-3xl' }"
  >
    <template #body>
      <div class="space-y-3">
        <div class="space-y-2">
          <UFormField label="理由">
            <UTextarea v-model="reason" :rows="2" class="w-full" />
          </UFormField>
          <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />
        </div>
        <div class="space-y-2 border-t border-(--ui-border) pt-3">
          <p class="text-sm font-medium">履歴</p>
          <p v-if="loading" class="text-(--ui-text-muted)">読み込み中…</p>
          <UAlert v-else-if="loadError" color="error" icon="i-lucide-circle-alert" :title="loadError" />
          <p v-else-if="items.length === 0" class="text-(--ui-text-muted)">履歴はありません</p>
          <div v-else class="overflow-x-auto">
            <table class="min-w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th v-for="c in columns" :key="c.key" :class="[cell, 'whitespace-nowrap']">{{ c.label }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in items" :key="item.key">
                  <td v-for="c in columns" :key="c.key" :class="cell">{{ item[c.key] }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
        <UButton
          v-for="a in actions"
          :key="a.kind"
          :label="a.label"
          :color="a.merge ? 'primary' : 'error'"
          :variant="a.merge ? 'solid' : 'outline'"
          :loading="saving"
          :disabled="saving"
          @click="save(a)"
        />
      </div>
    </template>
  </UModal>
</template>
