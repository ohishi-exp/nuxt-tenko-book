<script setup lang="ts">
import { bulkLocationBody, bulkLocationMessage } from '~/utils/tenko-locations'

// その日の場所が空の点呼を、点呼の端末の営業所でまとめて登録する (理由は必須。全件に同じ理由が付く)
const props = defineProps<{
  date: string
  /** 場所が空の点呼の件数 */
  count: number
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** 保存できた (結果の文言。点呼簿を読み直す) */
  saved: [message: string]
}>()

const api = useTenkoBookApi()
const { saving, error, run } = useBookWrite()
const reason = ref('')

watch(open, (v) => {
  if (!v) return
  reason.value = ''
  error.value = ''
})

const canSave = computed(() => !!reason.value.trim() && !saving.value)

async function submit() {
  if (!canSave.value) return
  const res = await run(name => api.postTenkoLocationsBulk(bulkLocationBody(props.date, reason.value, name)))
  if (res) {
    open.value = false
    emit('saved', bulkLocationMessage(res.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="端末の営業所でまとめて登録"
    :description="`場所が空の点呼 ${count} 件のうち、点呼の端末の営業所が 1 つに決まるものを、その営業所で登録します`"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden' }"
  >
    <template #body>
      <div class="space-y-3">
        <UFormField label="理由" required>
          <UTextarea v-model="reason" :rows="2" class="w-full" placeholder="例: 端末の営業所で点呼したため" />
        </UFormField>
        <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
        <UButton label="まとめて登録" :loading="saving" :disabled="!canSave" @click="submit" />
      </div>
    </template>
  </UModal>
</template>
