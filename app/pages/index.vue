<script setup lang="ts">
import { describeListFailure } from '@ohishi-exp/dtako-kit'
import type { Me } from '~/utils/tenko-book-api'

// 雛形: worker (rust-tenko-book-worker) への疎通確認だけ。点呼簿の本体は後のタスク。
const api = useTenkoBookApi()

const me = ref<Me | null>(null)
const loading = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    me.value = await api.me()
  }
  catch (e) {
    me.value = null
    error.value = describeListFailure(e, '「再読み込み」を押してください')
  }
  finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between gap-2">
      <h1 class="text-xl font-bold">点呼簿</h1>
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

    <UCard v-else-if="me">
      <p>ログイン中: {{ me.email }} / テナント {{ me.tenant_id }}</p>
    </UCard>

    <p v-else-if="loading" class="text-(--ui-text-muted)">読み込み中…</p>
  </div>
</template>
