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
  type MergeAction,
  type TenkoListItem,
} from '~/utils/tenko-book-table'
import { borrowCandidates } from '~/utils/tenko-links'
import { blankLocationCount, blankLocationNotice, locationOfficeOptions } from '~/utils/tenko-locations'
import {
  PRINT_MANUAL_COLOR_KEY,
  entryCellName,
  mergeTitle,
  parsePrintManualColor,
  writeTitle,
  type EntryTarget,
} from '~/utils/tenko-book-entries'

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

// 運行状況の ※ から運行をまとめる / 分ける
const mergeOpen = ref(false)
const mergeActions = ref<MergeAction[]>([])
const mergeModalTitle = ref('')
function openMerge(row: BookRow) {
  mergeActions.value = row.mergeActions
  mergeModalTitle.value = mergeTitle(row)
  mergeOpen.value = true
}

// 点呼一覧のモーダル (営業所の key か所属未確定。読み直した後も今の点呼簿から引く)
const UNASSIGNED_LIST = 'unassigned'
const listOpen = ref(false)
const listKey = ref('')
const listData = computed(() => {
  const v = view.value
  if (!v) return { title: '', items: [], links: [] }
  if (listKey.value === UNASSIGNED_LIST) return { title: '点呼一覧 所属未確定', items: v.unassignedTenkos, links: v.unassignedLinks }
  const o = v.offices.find(x => x.key === listKey.value)
  return o ? { title: `点呼一覧 ${o.heading}`, items: o.tenkos, links: o.links } : { title: '', items: [], links: [] }
})
function openList(key: string) {
  listKey.value = key
  listOpen.value = true
}

// 点呼の場所の登録 (1 件) と、端末の営業所でまとめて登録
const locationOpen = ref(false)
const locationTarget = ref<TenkoListItem | null>(null)
const locationOffices = computed(() => book.value ? locationOfficeOptions(book.value) : [])
function openLocation(item: TenkoListItem) {
  locationTarget.value = item
  locationOpen.value = true
}
const blankCount = computed(() => book.value ? blankLocationCount(book.value) : 0)
const blankNotice = computed(() => blankLocationNotice(blankCount.value))
const bulkOpen = ref(false)
const bulkMessage = ref('')
watch(date, () => {
  bulkMessage.value = ''
})
function onBulkSaved(message: string) {
  bulkMessage.value = message
  load()
}

// 手書き: 書く / 直す と、履歴 (直す・消す)
const writeOpen = ref(false)
const entryHistoryOpen = ref(false)
const entryTarget = ref<EntryTarget | null>(null)
const entryTitle = ref('')
/** 欄の名前 (「3834 山田 の乗務前」「本社 の本日の伝達事項」) */
const entryLabel = ref('')
/** 書く画面から「点呼を借りる」へ移れる欄 (乗務前・乗務後で借りられるときだけ) */
const writeBorrow = ref<{ officeKey: string, row: BookRow, kind: LinkKind } | null>(null)
function openWrite(officeKey: string, officeName: string, row: BookRow | null, target: EntryTarget) {
  const kind = target.slot === 'pre' || target.slot === 'post' ? target.slot : null
  writeBorrow.value = row && kind && row.slots?.[kind]?.canBorrow ? { officeKey, row, kind } : null
  entryLabel.value = entryCellName(row, target, officeName)
  editEntry(target)
}
/** 履歴の「直す」から (借りるは出さない) */
function editFromHistory(target: EntryTarget) {
  writeBorrow.value = null
  editEntry(target)
}
function borrowFromWrite() {
  const b = writeBorrow.value
  if (b) openBorrow(b.officeKey, b.row, b.kind)
}
function openEntryHistory(officeName: string, row: BookRow | null, target: EntryTarget) {
  entryTarget.value = target
  entryLabel.value = entryCellName(row, target, officeName)
  entryTitle.value = `${entryLabel.value}の手書きの履歴`
  entryHistoryOpen.value = true
}
/** 書く / 直す の入力を開く (履歴の「直す」からも) */
function editEntry(target: EntryTarget) {
  entryTarget.value = target
  entryTitle.value = writeTitle(entryLabel.value, target)
  writeOpen.value = true
}

// 印刷で手書きの欄に色を付けるか (既定は付けない。最後の選択を覚える)
function readPrintManualColor(): boolean {
  try {
    return parsePrintManualColor(localStorage.getItem(PRINT_MANUAL_COLOR_KEY))
  }
  catch {
    return false
  }
}
const printManualColor = ref(readPrintManualColor())
watch(printManualColor, (v) => {
  try {
    localStorage.setItem(PRINT_MANUAL_COLOR_KEY, v ? '1' : '0')
  }
  catch {
    // 覚えられなくてもこの画面では効く
  }
})

function print() {
  window.print()
}

// 毎朝 7 時のメールの見本 (表示中の日)
const mailPreviewOpen = ref(false)

// 「？」: 編集のしかたの手引き
const helpOpen = ref(false)
</script>

<template>
  <div class="space-y-4" :class="{ 'print-manual-color': printManualColor }">
    <div class="flex flex-wrap items-center justify-between gap-2 print:hidden">
      <div class="flex flex-wrap items-baseline gap-x-4">
        <h1 class="text-xl font-bold">点呼簿</h1>
        <ULink to="/operations" class="text-sm text-(--ui-text-muted) underline">運行の確認</ULink>
        <ULink to="/office-sources" class="text-sm text-(--ui-text-muted) underline">営業所の対応表</ULink>
        <ULink to="/mail-recipients" class="text-sm text-(--ui-text-muted) underline">メールの宛先</ULink>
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
        <UCheckbox v-model="printManualColor" label="手書きの欄に色を付けて印刷" />
        <UButton label="メールの見本" icon="i-lucide-mail" color="neutral" variant="outline" @click="mailPreviewOpen = true" />
        <UButton icon="i-lucide-circle-help" color="neutral" variant="outline" aria-label="編集のしかた" title="編集のしかた" @click="helpOpen = true" />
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

      <UAlert v-if="blankNotice" color="info" variant="subtle" icon="i-lucide-map-pin" class="print:hidden" :title="blankNotice">
        <template #actions>
          <UButton label="端末の営業所でまとめて登録" size="xs" color="neutral" variant="outline" @click="bulkOpen = true" />
        </template>
      </UAlert>
      <UAlert v-if="bulkMessage" color="success" variant="subtle" icon="i-lucide-check" class="print:hidden" :title="bulkMessage" />

      <p v-if="view.offices.length === 0 && view.unassigned.length === 0" class="text-(--ui-text-muted)">
        この日の記録はありません
      </p>

      <section v-for="o in view.offices" :key="o.key" class="print-section">
        <BookTable
          v-if="o.rows.length"
          :rows="o.rows"
          :office-id="o.key"
          :notice="o.notice"
          :company-name="o.companyName"
          :office-name="o.officeName"
          :date-label="dateLabel"
          :notes="o.notes"
          @others="openList(o.key)"
          @history="openHistory"
          @merge="openMerge"
          @write="(row, target) => openWrite(o.key, o.heading, row, target)"
          @entry-history="(row, target) => openEntryHistory(o.heading, row, target)"
        >
          <UButton label="点呼一覧" icon="i-lucide-list" size="xs" color="neutral" variant="outline" class="print:hidden" @click="openList(o.key)" />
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
          @others="openList(UNASSIGNED_LIST)"
        >
          <UButton label="点呼一覧" icon="i-lucide-list" size="xs" color="neutral" variant="outline" class="print:hidden" @click="openList(UNASSIGNED_LIST)" />
        </BookTable>
      </section>
    </template>

    <TenkoListModal v-model:open="listOpen" :title="listData.title" :items="listData.items" :links="listData.links" @location="openLocation" />
    <TenkoLocationModal v-model:open="locationOpen" :target="locationTarget" :offices="locationOffices" @saved="load" />
    <BulkLocationModal v-model:open="bulkOpen" :date="date" :count="blankCount" @saved="onBulkSaved" />
    <EntryEditModal v-model:open="writeOpen" :title="entryTitle" :target="entryTarget" :date="date" :can-borrow="!!writeBorrow" @saved="load" @borrow="borrowFromWrite" />
    <EntryHistoryModal v-model:open="entryHistoryOpen" :title="entryTitle" :target="entryTarget" :date="date" @saved="load" @edit="editFromHistory" />
    <BorrowTenkoModal v-model:open="borrowOpen" :title="linkTitle" :target="linkSlot" :date="date" :candidates="candidates" @saved="load" />
    <TenkoLinkHistoryModal v-model:open="historyOpen" :title="linkTitle" :target="linkSlot" :date="date" @saved="load" />
    <MailPreviewModal v-model:open="mailPreviewOpen" :date="date" />
    <MergeRowsModal v-model:open="mergeOpen" :title="mergeModalTitle" :actions="mergeActions" :date="date" @saved="load" />
    <HelpModal v-model:open="helpOpen" />
  </div>
</template>
