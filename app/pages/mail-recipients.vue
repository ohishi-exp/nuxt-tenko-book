<script setup lang="ts">
import {
  RECIPIENTS_LOAD_FAILED,
  mailRecipientErrorMessage,
  mailRecipientForm,
  memberCountLabel,
  type MailRecipient,
} from '~/utils/mail-recipients'

// 毎朝 7 時の点呼簿のメールの宛先 (notify のグループ「点呼簿」)。口は notify-worker の `/api/notify/alert-mail?group=tenko-book`
const api = useTenkoBookApi()
const recipients = ref<MailRecipient[]>([])
const loading = ref(false)
const error = ref('')
/** 切り替え中の宛先の id */
const busyId = ref('')

let seq = 0
async function load() {
  const mine = ++seq
  loading.value = true
  error.value = ''
  try {
    const res = await api.mailRecipients()
    if (mine === seq) recipients.value = res.recipients
  }
  catch (e) {
    if (mine === seq) error.value = mailRecipientErrorMessage(e, RECIPIENTS_LOAD_FAILED)
  }
  finally {
    if (mine === seq) loading.value = false
  }
}
onMounted(load)

const countLabel = computed(() => memberCountLabel(recipients.value))

async function setMember(r: MailRecipient, member: boolean) {
  busyId.value = r.id
  error.value = ''
  try {
    await api.putMailRecipientMember(r.id, member)
  }
  catch (e) {
    error.value = mailRecipientErrorMessage(e)
  }
  finally {
    busyId.value = ''
  }
  await load()
}

// 追加 (名前・メール。作ってグループに入れる。同じメールが在れば入れるだけ)
const name = ref('')
const email = ref('')
const adding = ref(false)
const addError = ref('')
async function add() {
  const form = mailRecipientForm(name.value, email.value)
  if ('error' in form) {
    addError.value = form.error
    return
  }
  adding.value = true
  addError.value = ''
  try {
    await api.postMailRecipient(form.body)
    name.value = ''
    email.value = ''
  }
  catch (e) {
    addError.value = mailRecipientErrorMessage(e)
    return
  }
  finally {
    adding.value = false
  }
  await load()
}

const th = 'border border-(--ui-border) px-2 py-1 text-left whitespace-nowrap'
const td = 'border border-(--ui-border) px-2 py-1'
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="space-y-1">
        <ULink to="/" class="text-sm text-(--ui-text-muted) underline">← 点呼簿へ戻る</ULink>
        <h1 class="text-xl font-bold">メールの宛先</h1>
        <p class="text-sm text-(--ui-text-muted)">毎朝 7 時に昨日の点呼簿をこの宛先へメールします。</p>
        <p class="text-sm text-(--ui-text-muted)">「宛先にする」を外すと、その人には送りません (宛先の登録そのものは残ります)。</p>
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

    <section class="space-y-2">
      <h2 class="font-bold">追加</h2>
      <div class="flex flex-wrap items-end gap-2">
        <UFormField label="名前">
          <UInput v-model="name" placeholder="例: 山田 太郎" />
        </UFormField>
        <UFormField label="メール">
          <UInput v-model="email" type="email" placeholder="例: yamada@example.com" class="min-w-72" />
        </UFormField>
        <UButton label="追加" icon="i-lucide-plus" :loading="adding" :disabled="adding" @click="add" />
      </div>
      <UAlert v-if="addError" color="error" icon="i-lucide-circle-alert" :title="addError" />
    </section>

    <p v-if="loading && recipients.length === 0" class="text-(--ui-text-muted)">読み込み中…</p>
    <template v-else>
      <p class="text-sm">{{ countLabel }}</p>
      <p v-if="recipients.length === 0" class="text-(--ui-text-muted)">メールのある宛先はまだありません</p>
      <table v-else class="w-full border-collapse bg-(--ui-bg) text-sm">
        <thead>
          <tr>
            <th :class="th">名前</th>
            <th :class="th">メール</th>
            <th :class="th">宛先にする</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in recipients" :key="r.id">
            <td :class="td">
              {{ r.name }}
              <span v-if="!r.enabled" class="text-xs text-(--ui-text-muted)">(無効)</span>
            </td>
            <td :class="td" class="break-all">{{ r.email }}</td>
            <td :class="td">
              <USwitch
                :model-value="r.member"
                :loading="busyId === r.id"
                :disabled="!!busyId"
                :aria-label="`${r.name} を宛先にする`"
                @update:model-value="(v) => setMember(r, v)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>
