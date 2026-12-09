<script setup lang="ts">
import { buildKirokuView } from '~/utils/tenko-book-table'

// 1 日分の点呼簿 (全ト協の「点呼記録簿」記入例の列。営業所ごとの車両 + 所属未確定)
const { date, book, loading, error, load, move } = useVehicleBook()
const view = computed(() => (book.value ? buildKirokuView(book.value, date.value) : null))
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-baseline gap-x-4">
        <h1 class="text-xl font-bold">点呼簿</h1>
        <ULink to="/operations" class="text-sm text-(--ui-text-muted) underline">運行の確認</ULink>
        <ULink to="/office-sources" class="text-sm text-(--ui-text-muted) underline">営業所の対応表</ULink>
      </div>
      <DayPicker v-model="date" :loading="loading" @move="move" @reload="load" />
    </div>

    <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />

    <p v-else-if="loading && !view" class="text-(--ui-text-muted)">読み込み中…</p>

    <template v-else-if="view">
      <UAlert v-if="view.unplacedNotice" color="warning" variant="subtle" icon="i-lucide-triangle-alert">
        <template #title>
          <ULink to="/office-sources" class="underline">{{ view.unplacedNotice }}</ULink>
        </template>
      </UAlert>

      <p v-if="view.offices.length === 0 && view.unassigned.length === 0" class="text-(--ui-text-muted)">
        この日の記録はありません
      </p>

      <section v-for="o in view.offices" :key="o.key" class="space-y-2">
        <h2 class="text-lg font-bold">{{ o.heading }}</h2>
        <BookTable v-if="o.rows.length" :rows="o.rows" />
        <p v-else class="text-(--ui-text-muted)">この営業所の車両はありません</p>
      </section>

      <section v-if="view.unassigned.length" class="space-y-2">
        <h2 class="text-lg font-bold">所属未確定</h2>
        <BookTable :rows="view.unassigned" unassigned />
      </section>
    </template>
  </div>
</template>
