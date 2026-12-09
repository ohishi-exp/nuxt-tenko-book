<script setup lang="ts">
import {
  MAIL_SEND_CONFIRM,
  mailPreviewErrorMessage,
  mailSendErrorMessage,
  mailSendResultMessage,
  type MailPreview,
  type MailSendResult,
} from '~/utils/mail-recipients'

// 毎朝 7 時に送る点呼簿のメールの見本 (その日の分)。HTML は sandbox の iframe に出す (script も外への遷移も止める)
// 「今すぐ送る」は確認の段を 1 回挟んで `POST /mail-send` (送信中は押せない)
const props = defineProps<{
  /** JST の YYYY-MM-DD */
  date: string
}>()
const open = defineModel<boolean>('open', { required: true })

const api = useTenkoBookApi()
const preview = ref<MailPreview | null>(null)
const loading = ref(false)
const error = ref('')

// 今すぐ送る
const confirming = ref(false)
const sending = ref(false)
const sendResult = ref<MailSendResult | null>(null)
const sendError = ref<{ message: string, toRecipients: boolean } | null>(null)

async function send() {
  if (sending.value) return
  sending.value = true
  sendResult.value = null
  sendError.value = null
  try {
    sendResult.value = await api.mailSend(props.date)
  }
  catch (e) {
    sendError.value = mailSendErrorMessage(e)
  }
  finally {
    sending.value = false
    confirming.value = false
  }
}

let seq = 0
async function load() {
  const mine = ++seq
  confirming.value = false
  sendResult.value = null
  sendError.value = null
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
      <div class="w-full space-y-3">
        <UAlert
          v-if="sendResult"
          :color="sendResult.failed > 0 ? 'warning' : 'success'"
          icon="i-lucide-mail-check"
          :title="mailSendResultMessage(sendResult)"
        />
        <UAlert v-if="sendError" color="error" icon="i-lucide-circle-alert" :title="sendError.message">
          <template v-if="sendError.toRecipients" #description>
            <ULink to="/mail-recipients" class="underline">メールの宛先の画面へ</ULink>
          </template>
        </UAlert>
        <UAlert v-if="confirming" color="warning" icon="i-lucide-send" :title="MAIL_SEND_CONFIRM">
          <template #actions>
            <UButton label="送る" icon="i-lucide-send" :loading="sending" :disabled="sending" @click="send" />
            <UButton label="やめる" color="neutral" variant="outline" :disabled="sending" @click="confirming = false" />
          </template>
        </UAlert>
        <div class="flex w-full justify-between gap-2">
          <UButton
            label="今すぐ送る"
            icon="i-lucide-send"
            color="primary"
            variant="outline"
            :disabled="!preview || confirming || sending"
            @click="confirming = true"
          />
          <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
        </div>
      </div>
    </template>
  </UModal>
</template>
