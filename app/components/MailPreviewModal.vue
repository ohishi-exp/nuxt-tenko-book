<script setup lang="ts">
import { mailPreviewErrorMessage, type MailPreview } from '~/utils/mail-recipients'

// 毎朝 7 時に送る点呼簿のメールの見本 (その日の分)。HTML は sandbox の iframe に出す (script も外への遷移も止める)
const props = defineProps<{
  /** JST の YYYY-MM-DD */
  date: string
}>()
const open = defineModel<boolean>('open', { required: true })

const api = useTenkoBookApi()
const preview = ref<MailPreview | null>(null)
const loading = ref(false)
const error = ref('')

let seq = 0
async function load() {
  const mine = ++seq
  loading.value = true
  error.value = ''
  preview.value = null
  try {
    const res = await api.mailPreview(props.date)
    if (mine === seq) preview.value = res
  }
  catch (e) {
    if (mine === seq) error.value = mailPreviewErrorMessage(e)
  }
  finally {
    if (mine === seq) loading.value = false
  }
}

watch(open, (v) => {
  if (v) load()
})
</script>

<template>
  <UModal
    v-model:open="open"
    title="メールの見本"
    :description="`${date} の点呼簿を毎朝 7 時のメールの形で出します`"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-4xl' }"
  >
    <template #body>
      <div class="space-y-3">
        <p v-if="loading" class="text-(--ui-text-muted)">読み込み中…</p>
        <UAlert v-else-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />
        <template v-else-if="preview">
          <p class="text-sm"><span class="text-(--ui-text-muted)">件名:</span> {{ preview.subject }}</p>
          <iframe
            :srcdoc="preview.html"
            sandbox=""
            title="メールの本文の見本"
            class="h-[70vh] w-full rounded border border-(--ui-border) bg-white"
          />
        </template>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
      </div>
    </template>
  </UModal>
</template>
