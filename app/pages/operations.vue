<script setup lang="ts">
import { filterByOffice } from '~/utils/office-filter'
import { buildOperationsView } from '~/utils/operations-table'

// 運行の確認 (営業所ごと・車両ごとの出庫・帰庫 (デジタコ) と運行の様子 (一番星))。営業所で絞れる
const { date, book, loading, error, load, move } = useVehicleBook()
const { office, options: officeItems } = useOfficeFilter(book)
const view = computed(() => (book.value ? filterByOffice(buildOperationsView(book.value, date.value), office.value) : null))
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-baseline gap-x-4">
        <h1 class="text-xl font-bold">運行の確認</h1>
        <ULink to="/" class="text-sm text-(--ui-text-muted) underline">← 点呼簿へ戻る</ULink>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <DayPicker v-model="date" :loading="loading" @move="move" @reload="load" />
        <USelect
          v-model="office"
          :items="officeItems"
          aria-label="営業所"
          class="min-w-80 max-w-full"
          :ui="{ value: 'whitespace-normal', content: 'min-w-fit max-w-(--reka-select-content-available-width)', itemLabel: 'whitespace-normal' }"
        />
      </div>
    </div>

    <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />

    <p v-else-if="loading && !view" class="text-(--ui-text-muted)">読み込み中…</p>

    <template v-else-if="view">
      <UAlert
        v-for="n in view.notices"
        :key="n"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="n"
      />

      <p v-if="view.offices.length === 0 && view.unassigned.length === 0" class="text-(--ui-text-muted)">
        この日の記録はありません
      </p>

      <section v-for="o in view.offices" :key="o.key" class="space-y-2">
        <h2 class="text-lg font-bold">{{ o.heading }}</h2>
        <OperationsTable v-if="o.rows.length" :rows="o.rows" />
        <p v-else class="text-(--ui-text-muted)">この営業所の車両はありません</p>
      </section>

      <section v-if="view.unassigned.length" class="space-y-2">
        <h2 class="text-lg font-bold">所属未確定</h2>
        <OperationsTable :rows="view.unassigned" unassigned />
      </section>
    </template>
  </div>
</template>
