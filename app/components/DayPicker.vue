<script setup lang="ts">
// 日付の選択・前日/翌日・再読み込み (点呼簿・運行の確認で共通)
defineProps<{
  loading: boolean
}>()
const date = defineModel<string>({ required: true })
const emit = defineEmits<{
  move: [days: number]
  reload: []
}>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UButton label="前日" icon="i-lucide-chevron-left" color="neutral" variant="outline" :disabled="loading || !date" @click="emit('move', -1)" />
    <UInput v-model="date" type="date" aria-label="日付" />
    <UButton label="翌日" trailing-icon="i-lucide-chevron-right" color="neutral" variant="outline" :disabled="loading || !date" @click="emit('move', 1)" />
    <UButton
      label="再読み込み"
      icon="i-lucide-refresh-cw"
      color="neutral"
      variant="outline"
      :loading="loading"
      :disabled="loading"
      @click="emit('reload')"
    />
  </div>
</template>
