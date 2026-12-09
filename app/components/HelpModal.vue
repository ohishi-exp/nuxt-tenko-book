<script setup lang="ts">
import { HELP_SECTIONS } from '~/utils/help'

// 点呼簿の「？」: 編集のしかたの手引き (文は app/utils/help.ts)
const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <UModal
    v-model:open="open"
    title="編集のしかた"
    description="点呼簿でできる編集と、その開き方"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <section v-for="s in HELP_SECTIONS" :key="s.title" class="space-y-1">
          <h3 class="font-bold">{{ s.title }}</h3>
          <p v-for="(line, i) in s.lines" :key="i" class="text-sm">{{ line }}</p>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end">
        <UButton label="閉じる" color="neutral" variant="outline" @click="open = false" />
      </div>
    </template>
  </UModal>
</template>
