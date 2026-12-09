<script setup lang="ts">
import {
  BOOK_PHASES,
  COLUMN_HEADING_LINES,
  DETECTOR_NOTE,
  cellText,
  phaseSpan,
  type BookRow,
  type BookUnassignedRow,
} from '~/utils/tenko-book-table'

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
}>()
const emit = defineEmits<{
  /** 「他 N 件」が押された (点呼一覧を開く) */
  others: []
}>()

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
            <td :class="[td, 'print-nowrap']">
              <div class="flex items-baseline gap-2">
                <span>{{ row.crew }}</span>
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
            <td :class="td">
              <div v-for="t in row.trips" :key="t">{{ t }}</div>
            </td>
            <template v-for="p in BOOK_PHASES" :key="p.key">
              <template v-for="col in p.columns" :key="`${p.key}-${col}`">
                <template v-if="col === 'alcohol'">
                  <td :class="td">
                    <div v-for="(c, i) in row[p.key]" :key="i"><ChoiceMarks :choices="c.detector" /></div>
                  </td>
                  <td :class="td">
                    <div v-for="(c, i) in row[p.key]" :key="i">
                      <ChoiceMarks :choices="c.drunk" />
                      <span v-if="c.drunkNote" class="ml-1 text-[0.8em]">{{ c.drunkNote }}</span>
                    </div>
                  </td>
                </template>
                <td v-else-if="col === 'method'" :class="td">
                  <div v-for="(c, i) in row[p.key]" :key="i"><ChoiceMarks :choices="c.method" /></div>
                </td>
                <td v-else :class="td">
                  <div v-for="(c, i) in row[p.key]" :key="i" class="min-h-[1.5em]">{{ cellText(c, col) }}</div>
                </td>
              </template>
            </template>
            <td v-if="props.unassigned" :class="td">{{ reasonOf(row) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
