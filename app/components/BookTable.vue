<script setup lang="ts">
import {
  BOOK_PHASES,
  COLUMN_HEADING_LINES,
  DETECTOR_NOTE,
  cellText,
  phaseSpan,
  type BookCell,
  type BookRow,
  type BookSlot,
  type BookUnassignedRow,
  type LinkKind,
  type PhaseKey,
} from '~/utils/tenko-book-table'
import { ENTRY_SLOT_LABELS, crewTarget, newMidTarget, statusTarget, tenkoTarget, type EntryTarget } from '~/utils/tenko-book-entries'

// 大石運輸倉庫の「点呼記録簿」1 枚 (営業所 1 つ分、または所属未確定)。
// 上部 (会社名・タイトル・押印欄・日付・伝達事項) と表。印刷でも営業所ごとにこの形で出す
const props = defineProps<{
  rows: (BookRow | BookUnassignedRow)[]
  companyName: string
  officeName: string
  /** 「2026 年 12 月 7 日 ( 月 )」 */
  dateLabel: string
  /** 所属未確定の表 (理由の列を末尾に足す) */
  unassigned?: boolean
  /** 表の下の備考 (1 要素 = 1 行。無ければ出さない) */
  notes?: string[]
}>()
const emit = defineEmits<{
  /** 「他 N 件」が押された (点呼一覧を開く) */
  others: []
  /** 空欄の「借りる」が押された */
  borrow: [row: BookRow, kind: LinkKind]
  /** 借りた欄の印 (※1) が押された (履歴とやめる) */
  history: [row: BookRow, kind: LinkKind]
  /** 「書く」「追加」が押された (手書きの入力) */
  write: [row: BookRow, target: EntryTarget]
  /** 手書きの欄が押された (手書きの履歴と直す・消す) */
  entryHistory: [row: BookRow, target: EntryTarget]
}>()

/** 欄の手書きの入力を開く (書けない行は何もしない) */
function openWrite(row: BookRow, target: EntryTarget | null) {
  if (target) emit('write', row, target)
}

function openEntryHistory(row: BookRow, target: EntryTarget | null) {
  if (target) emit('entryHistory', row, target)
}

/** 点呼の欄 1 件の手書きの材料 */
function cellTarget(row: BookRow, key: PhaseKey, c: BookCell): EntryTarget | null {
  return tenkoTarget(row, key, c)
}

/** 中間に 1 件足す (鍵は画面が振る) */
function addMid(row: BookRow) {
  openWrite(row, newMidTarget(row, crypto.randomUUID()))
}

/** 乗務前・乗務後の点呼時刻の欄の、手で借りる材料 (中間・デジタコでない行は null) */
function slotOf(row: BookRow, key: PhaseKey, column: string): BookSlot | null {
  if (column !== 'time' || key === 'mid') return null
  return row.slots?.[key] ?? null
}

function openBorrow(row: BookRow, key: PhaseKey) {
  if (key !== 'mid') emit('borrow', row, key)
}

function openHistory(row: BookRow, key: PhaseKey) {
  if (key !== 'mid') emit('history', row, key)
}

function reasonOf(row: BookRow | BookUnassignedRow): string {
  return 'reason' in row ? row.reason : ''
}

const th = 'px-1 py-0.5 font-normal'
const td = 'px-1 py-0.5 align-top whitespace-nowrap'
</script>

<template>
  <div class="book-sheet space-y-2">
    <div class="grid grid-cols-[1fr_auto_1fr] items-end gap-4">
      <div class="text-base font-bold">{{ props.companyName }}</div>
      <div class="book-title text-2xl font-bold">点 呼 記 録 簿</div>
      <div class="flex justify-end">
        <table class="book-stamp border-collapse text-xs">
          <tbody>
            <tr>
              <th class="px-2 py-0.5 font-normal">運行管理者</th>
              <th class="px-2 py-0.5 font-normal">補助者</th>
            </tr>
            <tr>
              <td class="h-12" />
              <td class="h-12" />
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-x-6 gap-y-1">
      <span class="text-base">{{ props.dateLabel }}</span>
      <span class="text-base font-bold">{{ props.officeName }}</span>
      <slot />
    </div>

    <div class="book-box flex text-sm">
      <div class="book-box-label px-2 py-1 whitespace-nowrap">本日の伝達事項</div>
      <div class="h-10 flex-1" />
    </div>

    <div class="print-table-wrap overflow-x-auto">
      <table class="print-table min-w-full border-collapse text-xs">
        <thead>
          <tr>
            <th colspan="3" :class="[th, 'text-left align-top']">
              <div v-for="line in DETECTOR_NOTE" :key="line">{{ line }}</div>
            </th>
            <th v-for="p in BOOK_PHASES" :key="p.key" :colspan="phaseSpan(p)" :class="[th, 'text-left align-top']">
              <div class="text-center text-sm font-bold">{{ p.label }}</div>
              <div v-for="n in p.notes" :key="n" class="print-nowrap whitespace-nowrap">・{{ n }}</div>
            </th>
            <th v-if="props.unassigned" rowspan="3" :class="[th, 'whitespace-nowrap']">理由</th>
          </tr>
          <tr>
            <th rowspan="2" :class="[th, 'print-nowrap whitespace-nowrap']">車番</th>
            <th rowspan="2" :class="[th, 'print-nowrap whitespace-nowrap']">乗務員</th>
            <th rowspan="2" :class="[th, 'print-nowrap whitespace-nowrap']">運行状況</th>
            <template v-for="p in BOOK_PHASES" :key="p.key">
              <template v-for="col in p.columns" :key="`${p.key}-${col}`">
                <th v-if="col === 'alcohol'" colspan="2" :class="th">
                  <div v-for="line in COLUMN_HEADING_LINES.alcohol" :key="line" class="print-nowrap whitespace-nowrap">{{ line }}</div>
                </th>
                <th v-else rowspan="2" :class="th">
                  <div v-for="line in COLUMN_HEADING_LINES[col]" :key="line" class="print-nowrap whitespace-nowrap">{{ line }}</div>
                </th>
              </template>
            </template>
          </tr>
          <tr>
            <template v-for="p in BOOK_PHASES" :key="p.key">
              <template v-for="col in p.columns" :key="`${p.key}-${col}`">
                <template v-if="col === 'alcohol'">
                  <th :class="th">
                    <div v-for="line in COLUMN_HEADING_LINES.detector" :key="line" class="print-nowrap whitespace-nowrap">{{ line }}</div>
                  </th>
                  <th :class="th">
                    <div v-for="line in COLUMN_HEADING_LINES.drunk" :key="line" class="print-nowrap whitespace-nowrap">{{ line }}</div>
                  </th>
                </template>
              </template>
            </template>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key">
            <td :class="[td, 'print-nowrap']">{{ row.vehicle }}</td>
            <td :class="[td, 'print-nowrap', { 'book-manual': !!row.crewEntry }]">
              <div class="flex items-baseline gap-2">
                <button v-if="row.crewEntry" type="button" class="text-left" @click="openEntryHistory(row, crewTarget(row))">{{ row.crew }}</button>
                <span v-else>{{ row.crew }}</span>
                <UButton
                  v-if="row.rowKey && !row.crewEntry"
                  icon="i-lucide-pencil"
                  aria-label="乗務員を書く"
                  title="乗務員を書く"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  class="print:hidden"
                  @click="openWrite(row, crewTarget(row))"
                />
                <button
                  v-if="row.othersLabel"
                  type="button"
                  class="text-xs text-(--ui-primary) underline print:hidden"
                  @click="emit('others')"
                >
                  {{ row.othersLabel }}
                </button>
              </div>
            </td>
            <td :class="[td, { 'book-manual': !!row.statusEntry }]">
              <div class="flex items-start gap-1">
                <button v-if="row.statusEntry" type="button" class="text-left whitespace-pre-line" @click="openEntryHistory(row, statusTarget(row))">{{ row.trips[0] }}</button>
                <div v-else>
                  <div v-for="t in row.trips" :key="t">{{ t }}</div>
                </div>
                <UButton
                  v-if="row.rowKey && !row.statusEntry"
                  icon="i-lucide-pencil"
                  aria-label="運行状況を書く"
                  title="運行状況を書く"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  class="print:hidden"
                  @click="openWrite(row, statusTarget(row))"
                />
              </div>
            </td>
            <template v-for="p in BOOK_PHASES" :key="p.key">
              <template v-for="col in p.columns" :key="`${p.key}-${col}`">
                <template v-if="col === 'alcohol'">
                  <td :class="td">
                    <div v-for="(c, i) in row[p.key]" :key="i" :class="{ 'book-manual': c.manual }"><ChoiceMarks :choices="c.detector" /></div>
                  </td>
                  <td :class="td">
                    <div v-for="(c, i) in row[p.key]" :key="i" :class="{ 'book-manual': c.manual }">
                      <ChoiceMarks :choices="c.drunk" />
                      <span v-if="c.drunkNote" class="ml-1 text-[0.8em]">{{ c.drunkNote }}</span>
                    </div>
                  </td>
                </template>
                <td v-else-if="col === 'method'" :class="td">
                  <div v-for="(c, i) in row[p.key]" :key="i" :class="{ 'book-manual': c.manual }"><ChoiceMarks :choices="c.method" /></div>
                </td>
                <td v-else :class="td">
                  <div v-for="(c, i) in row[p.key]" :key="i" class="min-h-[1.5em]" :class="{ 'book-manual': c.manual }">
                    <button
                      v-if="c.manual && col === 'time'"
                      type="button"
                      class="text-left"
                      @click="openEntryHistory(row, cellTarget(row, p.key, c))"
                    >
                      {{ cellText(c, col) }}
                    </button>
                    <template v-else>{{ cellText(c, col) }}</template>
                    <button
                      v-if="slotOf(row, p.key, col)?.mark"
                      type="button"
                      class="book-mark ml-0.5 text-(--ui-primary) underline print:text-inherit print:no-underline"
                      @click="openHistory(row, p.key)"
                    >
                      {{ slotOf(row, p.key, col)?.mark }}
                    </button>
                    <UButton
                      v-else-if="slotOf(row, p.key, col)?.canBorrow"
                      icon="i-lucide-link"
                      :aria-label="`${ENTRY_SLOT_LABELS[p.key]}に点呼を借りる`"
                      :title="`${ENTRY_SLOT_LABELS[p.key]}に点呼を借りる`"
                      size="xs"
                      color="neutral"
                      variant="ghost"
                      square
                      class="print:hidden"
                      @click="openBorrow(row, p.key)"
                    />
                    <UButton
                      v-if="col === 'time' && p.key !== 'mid' && row.rowKey && !c.manual"
                      icon="i-lucide-pencil"
                      :aria-label="`${ENTRY_SLOT_LABELS[p.key]}を書く`"
                      :title="`${ENTRY_SLOT_LABELS[p.key]}を書く`"
                      size="xs"
                      color="neutral"
                      variant="ghost"
                      square
                      class="print:hidden"
                      @click="openWrite(row, cellTarget(row, p.key, c))"
                    />
                  </div>
                  <UButton
                    v-if="col === 'time' && p.key === 'mid' && row.rowKey"
                    icon="i-lucide-plus"
                    aria-label="中間を追加"
                    title="中間を追加"
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    square
                    class="print:hidden"
                    @click="addMid(row)"
                  />
                </td>
              </template>
            </template>
            <td v-if="props.unassigned" :class="td">{{ reasonOf(row) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="props.notes && props.notes.length" class="book-notes text-xs">
      <div class="font-bold">備考</div>
      <div v-for="n in props.notes" :key="n">{{ n }}</div>
    </div>
  </div>
</template>
