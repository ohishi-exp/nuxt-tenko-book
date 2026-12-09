<script setup lang="ts">
import { linkBody } from '~/utils/tenko-links'
import type { BookSlot, TenkoListItem } from '~/utils/tenko-book-table'

// 空欄の乗務前・乗務後に、その乗務員のその日の点呼を 1 つ選んで借りる (理由は必須)
const props = defineProps<{
  title: string
  /** 借りる欄 (無ければ閉じている) */
  target: BookSlot | null
  date: string
  /** その乗務員のその日の点呼 (時刻順) */
  candidates: TenkoListItem[]
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** 保存できた (点呼簿を読み直す) */
  saved: []
}>()

const api = useTenkoBookApi()
const { saving, error, run } = useBookWrite()
const selected = ref('')
const reason = ref('')

watch(open, (v) => {
  if (!v) return
  selected.value = ''
  reason.value = ''
  error.value = ''
})

const canSave = computed(() => !!props.target && !!selected.value && !!reason.value.trim() && !saving.value)

async function submit() {
  if (!props.target || !canSave.value) return
  const target = props.target
  if (await run(name => api.postTenkoLink(linkBody(target, props.date, selected.value, reason.value, name)))) {
    open.value = false
    emit('saved')
  }
}

const cell = 'border border-(--ui-border) px-2 py-1 text-left whitespace-nowrap'
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="その乗務員のその日の点呼から 1 つ選び、理由を入れて保存します"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-3xl' }"
  >
    <template #body>
      <div class="space-y-3">
        <p v-if="candidates.length === 0" class="text-(--ui-text-muted)">この乗務員のこの日の点呼はありません</p>
        <div v-else class="overflow-x-auto">
          <table class="min-w-full border-collapse text-sm">
            <thead>
              <tr>
                <th :class="cell" />
                <th :class="cell">時刻</th>
                <th :class="cell">点呼簿で入った欄</th>
                <th :class="cell">車両</th>
                <th :class="cell">方法</th>
                <th :class="cell">点呼執行者</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in candidates" :key="item.key" class="cursor-pointer" @click="selected = item.id">
                <td :class="cell">
                  <input v-model="selected" type="radio" name="borrow-tenko" :value="item.id" :aria-label="`${item.time} の点呼`">
                </td>
                <td :class="cell">{{ item.time }}</td>
                <td :class="cell">{{ item.kind }}</td>
                <td :class="cell">{{ item.vehicle }}</td>
                <td :class="cell">{{ item.method }}</td>
                <td :class="cell">{{ item.manager }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <UFormField label="理由" required>
          <UTextarea v-model="reason" :rows="2" class="w-full" placeholder="例: 乗り換えのため、前の車両の始業点呼を参照" />
        </UFormField>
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
