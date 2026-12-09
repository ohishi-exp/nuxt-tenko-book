<script setup lang="ts">
import { HISTORY_FAILED, linkErrorMessage } from '~/utils/tenko-links'
import { entryBody, entryHistoryItems, type EntryHistoryItem, type EntryTarget } from '~/utils/tenko-book-entries'

// 手書きの欄の履歴 (新しい順) と「直す」「消す」(消すの理由は必須。消すと自動の値に戻る)
const props = defineProps<{
  title: string
  /** 履歴を見る欄 (無ければ閉じている) */
  target: EntryTarget | null
  date: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** 消すを保存できた (点呼簿を読み直す) */
  saved: []
  /** 「直す」が押された (入力を開く) */
  edit: [target: EntryTarget]
}>()

const api = useTenkoBookApi()
const { saving, error, run } = useBookWrite()
const items = ref<EntryHistoryItem[]>([])
const loading = ref(false)
const loadError = ref('')
const reason = ref('')

let seq = 0
async function load() {
  const t = props.target
  if (!t) return
  const mySeq = ++seq
  loading.value = true
  loadError.value = ''
  items.value = []
  try {
    const list = await api.entries(props.date, t.rowKey, t.slot, t.entryKey)
    if (mySeq === seq) items.value = entryHistoryItems(list)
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

const canRemove = computed(() => !!props.target && !!reason.value.trim() && !saving.value)

async function remove() {
  const t = props.target
  if (!t || !canRemove.value) return
  if (await run(name => api.postEntry(entryBody(t, props.date, null, reason.value, name)))) {
    open.value = false
    emit('saved')
  }
}

function edit() {
  const t = props.target
  if (!t) return
  open.value = false
  emit('edit', t)
}

const columns: { key: keyof EntryHistoryItem, label: string }[] = [
  { key: 'changedAt', label: '日時' },
  { key: 'changedBy', label: '変えた人' },
  { key: 'previous', label: '前の値' },
  { key: 'content', label: '中身' },
  { key: 'reason', label: '理由' },
]
const cell = 'border border-(--ui-border) px-2 py-1 text-left'
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="この欄に手で書いた履歴 (新しい順) と、直す・消す操作"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-3xl' }"
  >
    <template #body>
      <div class="space-y-3">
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
        <div class="space-y-2 border-t border-(--ui-border) pt-3">
          <UFormField label="消す理由" required>
            <UTextarea v-model="reason" :rows="2" class="w-full" />
          </UFormField>
          <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
        <UButton label="消す" color="error" variant="outline" :loading="saving" :disabled="!canRemove" @click="remove" />
        <UButton label="直す" @click="edit" />
      </div>
    </template>
  </UModal>
</template>
