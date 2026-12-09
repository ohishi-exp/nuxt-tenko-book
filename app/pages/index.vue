<script setup lang="ts">
import { filterByOffice, unplacedNoticeFor } from '~/utils/office-filter'
import {
  LINK_KIND_LABELS,
  bookDateLabel,
  buildBookView,
  vehicleNumber,
  type BookRow,
  type BookSlot,
  type LinkKind,
  type TenkoListItem,
} from '~/utils/tenko-book-table'
import type { DtakoLinkRow } from '~/utils/dtako-links'
import { borrowCandidates } from '~/utils/tenko-links'

// 1 日分の点呼簿 (大石運輸倉庫の「点呼記録簿」の様式。営業所ごとの車両 + 所属未確定)。営業所で絞れる
const { date, book, loading, error, load, move } = useVehicleBook()
const { office, options: officeItems } = useOfficeFilter(book)
const view = computed(() => {
  if (!book.value) return null
  const all = buildBookView(book.value, date.value)
  return { ...filterByOffice(all, office.value), unplacedNotice: unplacedNoticeFor(all.unplacedNotice, office.value) }
})
const dateLabel = computed(() => bookDateLabel(date.value))

// 空欄に点呼を借りる / 借りた欄の履歴とやめる のモーダル
const borrowOpen = ref(false)
const historyOpen = ref(false)
const linkSlot = ref<BookSlot | null>(null)
const linkTitle = ref('')
const candidates = ref<TenkoListItem[]>([])

function slotTitle(row: BookRow, kind: LinkKind): string {
  return `${vehicleNumber(row.vehicle)} ${row.crew} の${LINK_KIND_LABELS[kind]}点呼`
}

function openBorrow(officeKey: string, row: BookRow, kind: LinkKind) {
  const slot = row.slots?.[kind]
  if (!slot || !book.value) return
  linkSlot.value = slot
  linkTitle.value = `${slotTitle(row, kind)}に点呼を借りる`
  candidates.value = borrowCandidates(book.value, officeKey, slot.employeeId, date.value)
  borrowOpen.value = true
}

function openHistory(row: BookRow, kind: LinkKind) {
  const slot = row.slots?.[kind]
  if (!slot) return
  linkSlot.value = slot
  linkTitle.value = `${slotTitle(row, kind)} ${slot.mark} の履歴`
  historyOpen.value = true
}

// 点呼一覧のモーダル
const listOpen = ref(false)
const listTitle = ref('')
const listItems = ref<TenkoListItem[]>([])
const listLinks = ref<DtakoLinkRow[]>([])
function openList(heading: string, items: TenkoListItem[], links: DtakoLinkRow[]) {
  listTitle.value = `点呼一覧 ${heading}`
  listItems.value = items
  listLinks.value = links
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
        <USelect
          v-model="office"
          :items="officeItems"
          aria-label="営業所"
          class="min-w-80 max-w-full"
          :ui="{ value: 'whitespace-normal', content: 'min-w-fit max-w-(--reka-select-content-available-width)', itemLabel: 'whitespace-normal' }"
        />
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

      <section v-for="o in view.offices" :key="o.key" class="print-section">
        <BookTable
          v-if="o.rows.length"
          :rows="o.rows"
          :company-name="o.companyName"
          :office-name="o.officeName"
          :date-label="dateLabel"
          :notes="o.notes"
          @others="openList(o.heading, o.tenkos, o.links)"
          @borrow="(row, kind) => openBorrow(o.key, row, kind)"
          @history="openHistory"
        >
          <UButton label="点呼一覧" icon="i-lucide-list" size="xs" color="neutral" variant="outline" class="print:hidden" @click="openList(o.heading, o.tenkos, o.links)" />
        </BookTable>
        <template v-else>
          <h2 class="text-lg font-bold">{{ o.heading }}</h2>
          <p class="text-(--ui-text-muted)">この営業所の車両はありません</p>
        </template>
      </section>

      <section v-if="view.unassigned.length" class="print-section">
        <BookTable
          :rows="view.unassigned"
          company-name=""
          office-name="所属未確定"
          :date-label="dateLabel"
          unassigned
          @others="openList('所属未確定', view.unassignedTenkos, view.unassignedLinks)"
        >
          <UButton label="点呼一覧" icon="i-lucide-list" size="xs" color="neutral" variant="outline" class="print:hidden" @click="openList('所属未確定', view.unassignedTenkos, view.unassignedLinks)" />
        </BookTable>
      </section>
    </template>

    <TenkoListModal v-model:open="listOpen" :title="listTitle" :items="listItems" :links="listLinks" />
    <BorrowTenkoModal v-model:open="borrowOpen" :title="linkTitle" :target="linkSlot" :date="date" :candidates="candidates" @saved="load" />
    <TenkoLinkHistoryModal v-model:open="historyOpen" :title="linkTitle" :target="linkSlot" :date="date" @saved="load" />
  </div>
</template>
