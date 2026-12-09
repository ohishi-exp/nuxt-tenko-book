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
import {
  ENTRY_SLOT_LABELS,
  cellClick,
  crewTarget,
  newAddedRowTarget,
  newMidTarget,
  noticeTarget,
  statusTarget,
  tenkoTarget,
  vehicleTarget,
  type CellClick,
  type EntryTarget,
  type EntryValue,
  type StatusContent,
} from '~/utils/tenko-book-entries'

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
  /** 営業所の id (伝達事項と行の追加に使う。所属未確定の表は無い = 伝達事項の枠も行の追加も出さない) */
  officeId?: string
  /** 本日の伝達事項 (書いていなければ null) */
  notice?: EntryValue<StatusContent> | null
}>()
const emit = defineEmits<{
  /** 「他 N 件」が押された (点呼一覧を開く) */
  others: []
  /** 借りた欄の印 (※1) が押された (履歴とやめる) */
  history: [row: BookRow, kind: LinkKind]
  /** 手書きの無い欄が押された (書く。中間は新しく 1 件足す)。伝達事項・行の追加は row が null */
  write: [row: BookRow | null, target: EntryTarget]
  /** 手書きの欄が押された (手書きの履歴と直す・消す)。伝達事項は row が null */
  entryHistory: [row: BookRow | null, target: EntryTarget]
  /** 運行状況の ※ が押された (前の行とまとめる / 次の行とまとめる / 分ける) */
  merge: [row: BookRow]
}>()

/** 運行状況の ※: 選べることがあれば押せる (借りた点呼の ※ と同じ下線)、無ければ文字だけ */
function markTag(row: BookRow) {
  return row.mergeActions.length ? 'button' : 'span'
}
function markAttrs(row: BookRow) {
  const base = 'book-mark text-(--ui-primary) print:text-inherit'
  if (!row.mergeActions.length) return { class: base }
  return { type: 'button', class: `${base} underline print:no-underline`, 'aria-label': `運行状況 ${row.tripsMark} をまとめる / 分ける` }
}
function openMerge(row: BookRow) {
  if (row.mergeActions.length) emit('merge', row)
}

/** 本日の伝達事項の枠を押したら (書いていなければ書く、書いてあれば履歴) */
const noticeClick = computed(() => props.officeId ? cellClick(noticeTarget(props.officeId, props.notice ?? null), !!props.notice) : null)

function onNotice() {
  const click = noticeClick.value
  if (!click) return
  if (click.open === 'history') emit('entryHistory', null, click.target)
  else emit('write', null, click.target)
}

/** 「行を追加」(車番を書く。押すたびに新しい鍵) */
function addRow() {
  if (props.officeId) emit('write', null, newAddedRowTarget(props.officeId, crypto.randomUUID()))
}

/** 足した行の車番の欄を押したら (定義の履歴: 直す = 車番を直す、消す = 行を消す) */
function vehicleClick(row: BookRow): CellClick | null {
  return cellClick(vehicleTarget(row), true)
}

/** 乗務員の欄を押したら */
function crewClick(row: BookRow): CellClick | null {
  return cellClick(crewTarget(row), !!row.crewEntry)
}

/** 運行状況の欄を押したら */
function statusClick(row: BookRow): CellClick | null {
  return cellClick(statusTarget(row), !!row.statusEntry)
}

/** 点呼の欄 (乗務前・中間・乗務後) の空いた所を押したら。中間は新しく 1 件足す (鍵は画面が振る) */
function phaseClick(row: BookRow, key: PhaseKey): CellClick | null {
  if (key === 'mid') return cellClick(newMidTarget(row, ''), false)
  const c = row[key][0]
  return c ? cellClick(tenkoTarget(row, key, c), c.manual) : null
}

/** 押せる欄の見た目 (押せない欄は何も付けない) */
function clickClass(click: CellClick | null): string {
  return click ? 'book-clickable' : ''
}

/** 押せる欄のキーボード操作と読み上げ */
function clickAttrs(click: CellClick | null) {
  return click ? { tabindex: 0, role: 'button', 'aria-label': click.label, title: click.label } : {}
}

function onClick(row: BookRow, click: CellClick | null) {
  if (!click) return
  // 中間に足すときは押すたびに新しい鍵
  const target = click.target.slot === 'mid' && click.open === 'write' ? newMidTarget(row, crypto.randomUUID()) : click.target
  if (!target) return
  if (click.open === 'history') emit('entryHistory', row, target)
  else emit('write', row, target)
}

/** 中間の手書きの項目を押したら、その履歴 (欄の「追加」には行かない) */
function onMidItem(e: Event, row: BookRow, key: PhaseKey, c: BookCell) {
  if (key !== 'mid' || !c.manual) return
  const click = cellClick(tenkoTarget(row, 'mid', c), true)
  if (!click) return
  e.stopPropagation()
  emit('entryHistory', row, click.target)
}

const ENTRY_HISTORY_LABEL = `${ENTRY_SLOT_LABELS.mid}の手書きの履歴`

/** 乗務前・乗務後の点呼時刻の欄の、手で借りた材料 (中間・デジタコでない行は null) */
function slotOf(row: BookRow, key: PhaseKey, column: string): BookSlot | null {
  if (column !== 'time' || key === 'mid') return null
  return row.slots?.[key] ?? null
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

    <div v-if="props.officeId" class="book-box flex text-sm">
      <div class="book-box-label px-2 py-1 whitespace-nowrap">本日の伝達事項</div>
      <div
        class="min-h-10 flex-1 px-2 py-1 whitespace-pre-wrap"
        :class="[clickClass(noticeClick), { 'book-manual': !!props.notice }]"
        v-bind="clickAttrs(noticeClick)"
        @click="onNotice"
        @keydown.enter.space.self.prevent="onNotice"
      >{{ props.notice?.content.text }}</div>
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
            <td
              :class="[td, 'print-nowrap', clickClass(vehicleClick(row)), { 'book-manual': !!row.addedEntry }]"
              v-bind="clickAttrs(vehicleClick(row))"
              @click="onClick(row, vehicleClick(row))"
              @keydown.enter.space.self.prevent="onClick(row, vehicleClick(row))"
            >
              {{ row.vehicle }}
            </td>
            <td
              :class="[td, 'print-nowrap', clickClass(crewClick(row)), { 'book-manual': !!row.crewEntry }]"
              v-bind="clickAttrs(crewClick(row))"
              @click="onClick(row, crewClick(row))"
              @keydown.enter.space.self.prevent="onClick(row, crewClick(row))"
            >
              <div class="flex items-baseline gap-2">
                <span>{{ row.crew }}</span>
                <button
                  v-if="row.othersLabel"
                  type="button"
                  class="text-xs text-(--ui-primary) underline print:hidden"
                  @click.stop="emit('others')"
                >
                  {{ row.othersLabel }}
                </button>
              </div>
            </td>
            <td
              :class="[td, clickClass(statusClick(row)), { 'book-manual': !!row.statusEntry }]"
              v-bind="clickAttrs(statusClick(row))"
              @click="onClick(row, statusClick(row))"
              @keydown.enter.space.self.prevent="onClick(row, statusClick(row))"
            >
              <!-- 手書きの運行状況も trips の 1 行。※ は最後の行の後ろ (行が無ければ ※ だけ) -->
              <div v-for="(t, i) in row.trips" :key="i" class="whitespace-pre-line">{{ t }}<component :is="markTag(row)" v-if="row.tripsMark && i === row.trips.length - 1" v-bind="markAttrs(row)" class="ml-0.5" @click.stop="openMerge(row)">{{ row.tripsMark }}</component></div>
              <component :is="markTag(row)" v-if="row.tripsMark && !row.trips.length" v-bind="markAttrs(row)" @click.stop="openMerge(row)">{{ row.tripsMark }}</component>
            </td>
            <template v-for="p in BOOK_PHASES" :key="p.key">
              <template v-for="col in p.columns" :key="`${p.key}-${col}`">
                <template v-if="col === 'alcohol'">
                  <td
                    :class="[td, clickClass(phaseClick(row, p.key))]"
                    v-bind="clickAttrs(phaseClick(row, p.key))"
                    @click="onClick(row, phaseClick(row, p.key))"
                    @keydown.enter.space.self.prevent="onClick(row, phaseClick(row, p.key))"
                  >
                    <div v-for="(c, i) in row[p.key]" :key="i" :class="{ 'book-manual': c.manual }" @click="onMidItem($event, row, p.key, c)"><ChoiceMarks :choices="c.detector" /></div>
                  </td>
                  <td
                    :class="[td, clickClass(phaseClick(row, p.key))]"
                    v-bind="clickAttrs(phaseClick(row, p.key))"
                    @click="onClick(row, phaseClick(row, p.key))"
                    @keydown.enter.space.self.prevent="onClick(row, phaseClick(row, p.key))"
                  >
                    <div v-for="(c, i) in row[p.key]" :key="i" :class="{ 'book-manual': c.manual }" @click="onMidItem($event, row, p.key, c)">
                      <ChoiceMarks :choices="c.drunk" />
                      <span v-if="c.drunkNote" class="ml-1 text-[0.8em]">{{ c.drunkNote }}</span>
                    </div>
                  </td>
                </template>
                <td
                  v-else-if="col === 'method'"
                  :class="[td, clickClass(phaseClick(row, p.key))]"
                  v-bind="clickAttrs(phaseClick(row, p.key))"
                  @click="onClick(row, phaseClick(row, p.key))"
                  @keydown.enter.space.self.prevent="onClick(row, phaseClick(row, p.key))"
                >
                  <div v-for="(c, i) in row[p.key]" :key="i" :class="{ 'book-manual': c.manual }" @click="onMidItem($event, row, p.key, c)"><ChoiceMarks :choices="c.method" /></div>
                </td>
                <td
                  v-else
                  :class="[td, clickClass(phaseClick(row, p.key))]"
                  v-bind="clickAttrs(phaseClick(row, p.key))"
                  @click="onClick(row, phaseClick(row, p.key))"
                  @keydown.enter.space.self.prevent="onClick(row, phaseClick(row, p.key))"
                >
                  <div v-for="(c, i) in row[p.key]" :key="i" class="min-h-[1.5em]" :class="{ 'book-manual': c.manual }" @click="onMidItem($event, row, p.key, c)">
                    <button
                      v-if="p.key === 'mid' && c.manual && col === 'time' && row.rowKey"
                      type="button"
                      class="text-left"
                      :aria-label="ENTRY_HISTORY_LABEL"
                    >
                      {{ cellText(c, col) }}
                    </button>
                    <template v-else>{{ cellText(c, col) }}</template>
                    <button
                      v-if="slotOf(row, p.key, col)?.mark"
                      type="button"
                      class="book-mark ml-0.5 text-(--ui-primary) underline print:text-inherit print:no-underline"
                      @click.stop="openHistory(row, p.key)"
                    >
                      {{ slotOf(row, p.key, col)?.mark }}
                    </button>
                  </div>
                </td>
              </template>
            </template>
            <td v-if="props.unassigned" :class="td">{{ reasonOf(row) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="props.officeId" class="print:hidden">
      <UButton label="行を追加" icon="i-lucide-plus" size="xs" color="neutral" variant="outline" @click="addRow" />
    </div>

    <div v-if="props.notes && props.notes.length" class="book-notes text-xs">
      <div class="font-bold">備考</div>
      <div v-for="n in props.notes" :key="n">{{ n }}</div>
    </div>
  </div>
</template>
