<script setup lang="ts">
import { buildKirokuView, printDateLabel, type TenkoListItem } from '~/utils/tenko-book-table'

// 1 日分の点呼簿 (全ト協の「点呼記録簿」記入例の列。営業所ごとの車両 + 所属未確定)
const { date, book, loading, error, load, move } = useVehicleBook()
const view = computed(() => (book.value ? buildKirokuView(book.value, date.value) : null))
const printDate = computed(() => printDateLabel(date.value))

// 点呼一覧のモーダル
const listOpen = ref(false)
const listTitle = ref('')
const listItems = ref<TenkoListItem[]>([])
function openList(heading: string, items: TenkoListItem[]) {
  listTitle.value = `点呼一覧 ${heading}`
  listItems.value = items
  listOpen.value = true
}

function print() {
  window.print()
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2 print:hidden">
      <div class="flex flex-wrap items-baseline gap-x-4">
        <h1 class="text-xl font-bold">点呼簿</h1>
        <ULink to="/operations" class="text-sm text-(--ui-text-muted) underline">運行の確認</ULink>
        <ULink to="/office-sources" class="text-sm text-(--ui-text-muted) underline">営業所の対応表</ULink>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <DayPicker v-model="date" :loading="loading" @move="move" @reload="load" />
        <UButton label="印刷" icon="i-lucide-printer" color="neutral" variant="outline" :disabled="!view" @click="print" />
      </div>
    </div>

    <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" class="print:hidden" />

    <p v-else-if="loading && !view" class="text-(--ui-text-muted) print:hidden">読み込み中…</p>

    <template v-else-if="view">
      <UAlert v-if="view.unplacedNotice" color="warning" variant="subtle" icon="i-lucide-triangle-alert" class="print:hidden">
        <template #title>
          <ULink to="/office-sources" class="underline">{{ view.unplacedNotice }}</ULink>
        </template>
      </UAlert>

      <p v-if="view.offices.length === 0 && view.unassigned.length === 0" class="text-(--ui-text-muted)">
        この日の記録はありません
      </p>

      <section v-for="o in view.offices" :key="o.key" class="print-section space-y-2">
        <p class="hidden text-sm print:block">点呼記録簿　{{ printDate }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-lg font-bold">{{ o.heading }}</h2>
          <UButton label="点呼一覧" icon="i-lucide-list" size="xs" color="neutral" variant="outline" class="print:hidden" @click="openList(o.heading, o.tenkos)" />
        </div>
        <BookTable v-if="o.rows.length" :rows="o.rows" @others="openList(o.heading, o.tenkos)" />
        <p v-else class="text-(--ui-text-muted)">この営業所の車両はありません</p>
      </section>

      <section v-if="view.unassigned.length" class="print-section space-y-2">
        <p class="hidden text-sm print:block">点呼記録簿　{{ printDate }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-lg font-bold">所属未確定</h2>
          <UButton label="点呼一覧" icon="i-lucide-list" size="xs" color="neutral" variant="outline" class="print:hidden" @click="openList('所属未確定', view.unassignedTenkos)" />
        </div>
        <BookTable :rows="view.unassigned" unassigned @others="openList('所属未確定', view.unassignedTenkos)" />
      </section>
    </template>

    <TenkoListModal v-model:open="listOpen" :title="listTitle" :items="listItems" />
  </div>
</template>
