<script setup lang="ts">
import { AuthToolbar } from '@ippoan/auth-client'
import { LOGOUT_HINT } from '~/utils/manager-gate'

// 点呼簿を開けるのは運行管理者だけ。/me を読み終えるまで・開けないときは中身 (各画面) を出さない
const { denial, checked } = useManagerGate()
</script>

<template>
  <div class="min-h-screen bg-(--ui-bg-muted) print:bg-white">
    <header class="border-b border-(--ui-border) bg-(--ui-bg) print:hidden">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 px-2 py-3 sm:px-4">
        <NuxtLink to="/" class="font-bold">点呼簿</NuxtLink>
        <AuthToolbar :show-copy-url="false" :show-qr="false" class="ml-auto" />
      </div>
    </header>
    <!-- 点呼簿・運行の確認は表が広いので画面の幅いっぱいに使う (幅の上限は各ページで) -->
    <main class="px-2 py-6 sm:px-4 print:p-0">
      <div v-if="denial" class="mx-auto max-w-xl">
        <UAlert color="warning" variant="subtle" icon="i-lucide-lock" :title="denial.title">
          <template #description>
            <p>{{ denial.detail }}</p>
            <p v-if="denial.showLogout" class="mt-1">{{ LOGOUT_HINT }}</p>
          </template>
        </UAlert>
      </div>
      <p v-else-if="!checked" class="text-sm text-(--ui-text-muted)">読み込み中…</p>
      <slot v-else />
    </main>
  </div>
</template>
