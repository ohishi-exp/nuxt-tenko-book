<script setup lang="ts">
import { HISTORY_FAILED, linkErrorMessage } from '~/utils/tenko-links'
import { locationBody, locationHistoryItems, type LocationHistoryItem } from '~/utils/tenko-locations'
import type { TenkoListItem } from '~/utils/tenko-book-table'

// 点呼 1 件の場所 (点呼の営業所) を登録する。登録済みなら履歴と「変更」「登録をやめる」(理由は必須)
const props = defineProps<{
  /** 場所を登録する点呼 (無ければ閉じている) */
  target: TenkoListItem | null
  /** 選べる営業所 */
  offices: { label: string, value: string }[]
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** 保存できた (点呼簿を読み直す) */
  saved: []
}>()

const api = useTenkoBookApi()
const { saving, error, run } = useBookWrite()
const office = ref<string | undefined>(undefined)
const reason = ref('')
const items = ref<LocationHistoryItem[]>([])
const loading = ref(false)
const loadError = ref('')

let seq = 0
async function load() {
  const t = props.target
  if (!t?.locationRegistered) return
  const mySeq = ++seq
  loading.value = true
  loadError.value = ''
  try {
    const list = await api.tenkoLocations(t.id)
    if (mySeq === seq) items.value = locationHistoryItems(list)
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
  office.value = undefined
  reason.value = ''
  error.value = ''
  items.value = []
  load()
})

const title = computed(() => props.target ? `${props.target.time} ${props.target.crew} の点呼の場所` : '点呼の場所')
const hasReason = computed(() => !!reason.value.trim() && !saving.value)

async function submit(officeId: string | null) {
  const t = props.target
  if (!t || !hasReason.value) return
  if (await run(name => api.postTenkoLocation(locationBody(t, officeId, reason.value, name)))) {
    open.value = false
    emit('saved')
  }
}

const columns: { key: keyof LocationHistoryItem, label: string }[] = [
  { key: 'changedAt', label: '日時' },
  { key: 'changedBy', label: '変えた人' },
  { key: 'previous', label: '前の値' },
  { key: 'office', label: '登録した場所' },
  { key: 'reason', label: '理由' },
]
const cell = 'border border-(--ui-border) px-2 py-1 text-left'
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="点呼の場所 (営業所) を選び、理由を入れて保存します。点呼の記録そのものは変わりません"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-3xl' }"
  >
    <template #body>
      <div v-if="target" class="space-y-3">
        <p class="text-sm">今の場所: {{ target.location }}<span v-if="target.locationRegistered" class="ml-2 text-(--ui-text-muted)">(登録済み)</span></p>
        <template v-if="target.locationRegistered">
          <p v-if="loading" class="text-(--ui-text-muted)">読み込み中…</p>
          <UAlert v-else-if="loadError" color="error" icon="i-lucide-circle-alert" :title="loadError" />
          <div v-else-if="items.length" class="overflow-x-auto">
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
        </template>
        <UFormField label="場所 (営業所)" required>
          <USelect v-model="office" :items="offices" placeholder="営業所を選ぶ" class="w-full" />
        </UFormField>
        <UFormField label="理由" required>
          <UTextarea v-model="reason" :rows="2" class="w-full" placeholder="例: 本社の端末で点呼したが場所が入っていなかった" />
        </UFormField>
        <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
        <UButton
          v-if="target?.locationRegistered"
          label="登録をやめる"
          color="error"
          variant="outline"
          :loading="saving"
          :disabled="!hasReason"
          @click="submit(null)"
        />
        <UButton
          :label="target?.locationRegistered ? '変更' : '登録'"
          :loading="saving"
          :disabled="!hasReason || !office"
          @click="submit(office ?? null)"
        />
      </div>
    </template>
  </UModal>
</template>
