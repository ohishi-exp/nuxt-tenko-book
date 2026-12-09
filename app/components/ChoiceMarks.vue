<script setup lang="ts">
import type { Choice } from '~/utils/tenko-book-table'

// 様式の「1・2・3」「有・無」(該当だけ丸で囲む)
defineProps<{
  choices: Choice[]
}>()
</script>

<template>
  <span class="whitespace-nowrap">
    <template v-for="(ch, i) in choices" :key="ch.label">
      <span v-if="i">・</span>
      <span :class="['book-choice', ch.circled && 'book-choice-on']">{{ ch.label }}</span>
    </template>
  </span>
</template>
