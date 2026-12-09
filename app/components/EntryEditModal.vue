<script setup lang="ts">
import {
  METHOD_ITEMS,
  PRESENCE_ITEMS,
  entryBody,
  entryField,
  tenkoContent,
  tenkoForm,
  textContent,
  textOf,
  type EntryTarget,
} from '~/utils/tenko-book-entries'

// 点呼簿の欄に手で書く / 直す (理由は任意)。乗務員・運行状況は文字、点呼の欄は様式どおりの項目
const props = defineProps<{
  title: string
  /** 書く欄 (無ければ閉じている) */
  target: EntryTarget | null
  date: string
  /** 空欄で点呼を借りられる (乗務前・乗務後のデジタコの行)。「点呼を借りる」を出す */
  canBorrow?: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** 保存できた (点呼簿を読み直す) */
  saved: []
  /** 「点呼を借りる」が押された (この画面を閉じて借りる画面へ) */
  borrow: []
}>()

const api = useTenkoBookApi()
const { saving, error, run } = useBookWrite()
const text = ref('')
const form = ref(tenkoForm(null))
const reason = ref('')

const isText = computed(() => props.target?.slot === 'crew' || props.target?.slot === 'status')
/** 文字の欄の名前と形 (運行状況・本日の伝達事項・車番) */
const field = computed(() => props.target ? entryField(props.target) : null)

watch(open, (v) => {
  if (!v) return
  const content = props.target?.content ?? null
  text.value = textOf(content)
  form.value = tenkoForm(content && 'time' in content ? content : null)
  reason.value = ''
  error.value = ''
})

/** 送る中身 (形が足りなければ null) */
const content = computed(() => {
  const slot = props.target?.slot
  if (slot === 'crew' || slot === 'status') return textContent(slot, text.value)
  return tenkoContent(form.value)
})
const timeInvalid = computed(() => !isText.value && !!form.value.time.trim() && !tenkoContent(form.value))

const canSave = computed(() => !!props.target && !!content.value && !saving.value)

async function submit() {
  const t = props.target
  const c = content.value
  if (!t || !c || !canSave.value) return
  if (await run(name => api.postEntry(entryBody(t, props.date, c, reason.value, name)))) {
    open.value = false
    emit('saved')
  }
}

function borrowInstead() {
  open.value = false
  emit('borrow')
}

/** 様式の入力欄 (文字の欄) */
const textFields: { key: 'location' | 'checks' | 'manager' | 'note', label: string }[] = [
  { key: 'location', label: '場所' },
  { key: 'checks', label: '確認事項' },
  { key: 'manager', label: '点呼者' },
  { key: 'note', label: '備考' },
]
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="手書きは点呼簿の上の書き足しです (点呼の記録そのものは変わりません)"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-3">
        <UFormField v-if="isText && field" :label="field.label" required>
          <UTextarea v-if="field.rows" v-model="text" :rows="field.rows" class="w-full" />
          <UInput v-else v-model="text" class="w-full" />
        </UFormField>
        <template v-else>
          <UFormField label="点呼時刻 (HH:MM)" required :error="timeInvalid ? '時刻は 7:05 や 07:05 の形で入れてください' : undefined">
            <UInput v-model="form.time" placeholder="07:05" class="w-32" />
          </UFormField>
          <UFormField label="対面①電話②遠隔③">
            <URadioGroup v-model="form.method" :items="METHOD_ITEMS" orientation="horizontal" />
          </UFormField>
          <div class="flex flex-wrap gap-6">
            <UFormField label="検知器使用">
              <URadioGroup v-model="form.detector" :items="PRESENCE_ITEMS" orientation="horizontal" />
            </UFormField>
            <UFormField label="酒気帯び">
              <URadioGroup v-model="form.drunk" :items="PRESENCE_ITEMS" orientation="horizontal" />
            </UFormField>
          </div>
          <UFormField v-for="f in textFields" :key="f.key" :label="f.label">
            <UInput v-model="form[f.key]" class="w-full" />
          </UFormField>
        </template>
        <UFormField label="理由">
          <UTextarea v-model="reason" :rows="2" class="w-full" placeholder="例: 電話点呼の記録を手で書き足す" />
        </UFormField>
        <div v-if="canBorrow" class="flex items-center gap-2 border-t border-(--ui-border) pt-3 text-sm">
          <span class="text-(--ui-text-muted)">手で書く代わりに、その乗務員のその日の点呼を借りることもできます</span>
          <UButton label="点呼を借りる" icon="i-lucide-link" size="xs" color="neutral" variant="outline" class="shrink-0" @click="borrowInstead" />
        </div>
        <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
        <UButton label="保存" :loading="saving" :disabled="!canSave" @click="submit" />
      </div>
    </template>
  </UModal>
</template>
