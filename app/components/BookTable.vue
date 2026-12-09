<script setup lang="ts">
import { FIELD_HEADING_LINES, PHASES, type KirokuRow, type KirokuUnassignedRow } from '~/utils/tenko-book-table'

// 点呼記録簿の表 1 つ (営業所 1 つ分、または所属未確定)。列は全ト協の記入例どおり
const props = defineProps<{
  rows: (KirokuRow | KirokuUnassignedRow)[]
  /** 所属未確定の表 (理由の列を足す) */
  unassigned?: boolean
}>()
const emit = defineEmits<{
  /** 「他 N 件」が押された (点呼一覧を開く) */
  others: []
}>()

function reasonOf(row: KirokuRow | KirokuUnassignedRow): string {
  return 'reason' in row ? row.reason : ''
}

const th = 'border border-(--ui-border) px-2 py-1'
const sub = `${th} text-left align-bottom text-xs font-normal text-(--ui-text-muted)`
const td = 'border border-(--ui-border) px-2 py-1 align-top whitespace-nowrap'
</script>

<template>
  <div class="print-table-wrap overflow-x-auto">
    <table class="print-table min-w-full border-collapse bg-(--ui-bg) text-sm">
      <thead>
        <tr>
          <th rowspan="2" :class="[th, 'print-col-driver text-left whitespace-nowrap']">運転者名</th>
          <th rowspan="2" :class="[th, 'print-col-vehicle text-left whitespace-nowrap']">車両番号</th>
          <th v-if="props.unassigned" rowspan="2" :class="[th, 'text-left whitespace-nowrap']">理由</th>
          <th v-for="p in PHASES" :key="p.key" :colspan="p.fields.length" :class="[th, 'text-center whitespace-nowrap']">{{ p.label }}</th>
        </tr>
        <tr>
          <template v-for="p in PHASES" :key="p.key">
            <th v-for="f in p.fields" :key="`${p.key}-${f}`" :class="sub">
              <div v-for="line in FIELD_HEADING_LINES[f]" :key="line" class="print-nowrap whitespace-nowrap">{{ line }}</div>
            </th>
          </template>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <td :class="[td, 'print-col-driver']">
            <div class="flex items-baseline gap-2">
              <span>{{ row.driver }}</span>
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
          <td :class="[td, 'print-col-vehicle']">{{ row.vehicle }}</td>
          <td v-if="props.unassigned" :class="td">{{ reasonOf(row) }}</td>
          <template v-for="p in PHASES" :key="p.key">
            <td v-for="f in p.fields" :key="`${p.key}-${f}`" :class="td">
              <div v-for="(c, i) in row[p.key]" :key="i">{{ c[f] }}</div>
            </td>
          </template>
        </tr>
      </tbody>
    </table>
  </div>
</template>
