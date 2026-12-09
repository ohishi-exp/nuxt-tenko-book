<script setup lang="ts">
import { AuthToolbar } from '@ippoan/auth-client'
</script>

<template>
  <div class="min-h-screen bg-(--ui-bg-muted) print:bg-white">
    <header class="border-b border-(--ui-border) bg-(--ui-bg) print:hidden">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <NuxtLink to="/" class="font-bold">点呼簿</NuxtLink>
        <AuthToolbar :show-copy-url="false" :show-qr="false" class="ml-auto" />
      </div>
    </header>
    <main class="mx-auto max-w-7xl px-4 py-6 print:max-w-none print:p-0">
      <slot />
    </main>
  </div>
</template>
