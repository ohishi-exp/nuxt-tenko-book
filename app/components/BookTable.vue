<script setup lang="ts">
import { EMPTY, type BookRow, type TenkoCell, type UnassignedRow } from '~/utils/tenko-book-table'

// 点呼簿の表 1 つ (営業所 1 つ分、または所属未確定)
const props = defineProps<{
  rows: (BookRow | UnassignedRow)[]
  /** 区別なしの点呼の列を出すか (その日 1 件でもあれば) */
  hasNormal: boolean
  /** 所属未確定の表 (一番星の部門・デジタコの営業所・理由の列を足す) */
  unassigned?: boolean
}>()

const fields: { key: keyof TenkoCell, label: string }[] = [
  { key: 'time', label: '時刻' },
  { key: 'method', label: '方法' },
  { key: 'alcohol', label: 'アルコール' },
  { key: 'manager', label: '点呼者' },
]

const extras: { key: 'ichibanDept' | 'dtakoOffice' | 'reason', label: string }[] = [
  { key: 'ichibanDept', label: '一番星の部門' },
  { key: 'dtakoOffice', label: 'デジタコの営業所' },
  { key: 'reason', label: '理由' },
]

const extraCols = computed(() => (props.unassigned ? extras : []))
const afterTrips = computed(() => {
  const cols: { key: 'post' | 'normal', label: string }[] = [{ key: 'post', label: '乗務後点呼' }]
  if (props.hasNormal) cols.push({ key: 'normal', label: '点呼 (区別なし)' })
  return cols
})

function extra(row: BookRow | UnassignedRow, key: 'ichibanDept' | 'dtakoOffice' | 'reason'): string {
  return (row as UnassignedRow)[key]
}

const th = 'border border-(--ui-border) px-2 py-1 whitespace-nowrap'
const sub = `${th} text-left font-normal text-(--ui-text-muted)`
const td = 'border border-(--ui-border) px-2 py-1 align-top whitespace-nowrap'
</script>

<template>
  <div class="overflow-x-auto">
    <table class="min-w-full border-collapse bg-(--ui-bg) text-sm">
      <thead>
        <tr>
          <th rowspan="2" :class="[th, 'text-left']">乗務員</th>
          <th v-for="x in extraCols" :key="x.key" rowspan="2" :class="[th, 'text-left']">{{ x.label }}</th>
          <th :colspan="fields.length" :class="[th, 'text-center']">乗務前点呼</th>
          <th rowspan="2" :class="[th, 'text-left']">出庫 (デジタコ)</th>
          <th rowspan="2" :class="[th, 'text-left']">運行の様子 (一番星)</th>
          <th rowspan="2" :class="[th, 'text-left']">帰庫 (デジタコ)</th>
          <th v-for="c in afterTrips" :key="c.key" :colspan="fields.length" :class="[th, 'text-center']">{{ c.label }}</th>
        </tr>
        <tr>
          <th v-for="f in fields" :key="`pre-${f.key}`" :class="sub">{{ f.label }}</th>
          <template v-for="c in afterTrips" :key="c.key">
            <th v-for="f in fields" :key="`${c.key}-${f.key}`" :class="sub">{{ f.label }}</th>
          </template>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.employee_id">
          <td :class="td">{{ row.name }}</td>
          <td v-for="x in extraCols" :key="x.key" :class="td">{{ extra(row, x.key) }}</td>
          <td v-for="f in fields" :key="`pre-${f.key}`" :class="td">{{ row.pre?.[f.key] ?? EMPTY }}</td>
          <td :class="td">{{ row.garageOut }}</td>
          <td :class="td">
            <div v-for="(t, i) in row.trips" :key="i">{{ t }}</div>
          </td>
          <td :class="td">{{ row.garageIn }}</td>
          <template v-for="c in afterTrips" :key="c.key">
            <td v-for="f in fields" :key="`${c.key}-${f.key}`" :class="td">{{ row[c.key]?.[f.key] ?? EMPTY }}</td>
          </template>
        </tr>
      </tbody>
    </table>
  </div>
</template>
