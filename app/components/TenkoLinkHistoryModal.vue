<script setup lang="ts">
import { HISTORY_FAILED, linkBody, linkErrorMessage, linkHistoryItems, type LinkHistoryItem } from '~/utils/tenko-links'
import type { BookSlot } from '~/utils/tenko-book-table'

// 手で借りた欄 (※ の印) の履歴と「借りるのをやめる」(理由は必須)
const props = defineProps<{
  title: string
  /** 履歴を見る欄 (無ければ閉じている) */
  target: BookSlot | null
  date: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** やめるを保存できた (点呼簿を読み直す) */
  saved: []
}>()

const api = useTenkoBookApi()
const { saving, error, run } = useBookWrite()
const items = ref<LinkHistoryItem[]>([])
const loading = ref(false)
const loadError = ref('')
const reason = ref('')

let seq = 0
async function load() {
  const slot = props.target
  if (!slot) return
  const mySeq = ++seq
  loading.value = true
  loadError.value = ''
  items.value = []
  try {
    const links = await api.tenkoLinks(props.date, slot.unkoNo, slot.employeeId)
    if (mySeq === seq) items.value = linkHistoryItems(links, slot.kind, props.date)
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

const canCancel = computed(() => !!props.target && !!reason.value.trim() && !saving.value)

async function cancelLink() {
  if (!props.target || !canCancel.value) return
  const target = props.target
  if (await run(name => api.postTenkoLink(linkBody(target, props.date, null, reason.value, name)))) {
    open.value = false
    emit('saved')
  }
}

const columns: { key: keyof LinkHistoryItem, label: string }[] = [
  { key: 'changedAt', label: '日時' },
  { key: 'changedBy', label: '変えた人' },
  { key: 'previous', label: '前の値' },
  { key: 'tenkoTime', label: '点呼の時刻' },
  { key: 'reason', label: '理由' },
]
const cell = 'border border-(--ui-border) px-2 py-1 text-left'
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="この欄に点呼を借りた履歴 (新しい順) と、借りるのをやめる操作"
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
          <UFormField label="借りるのをやめる理由" required>
            <UTextarea v-model="reason" :rows="2" class="w-full" />
          </UFormField>
          <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />
        </div>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
        <UButton label="借りるのをやめる" color="error" variant="outline" :loading="saving" :disabled="!canCancel" @click="cancelLink" />
      </div>
    </template>
  </UModal>
</template>
