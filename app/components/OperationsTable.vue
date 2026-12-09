<script setup lang="ts">
import type { OperationRow, OperationUnassignedRow } from '~/utils/operations-table'

// 運行の確認の表 1 つ (営業所 1 つ分、または所属未確定)
const props = defineProps<{
  rows: (OperationRow | OperationUnassignedRow)[]
  /** 所属未確定の表 (理由の列を足す) */
  unassigned?: boolean
}>()

function reasonOf(row: OperationRow | OperationUnassignedRow): string {
  return 'reason' in row ? row.reason : ''
}

const th = 'border border-(--ui-border) px-2 py-1 text-left whitespace-nowrap'
const td = 'border border-(--ui-border) px-2 py-1 align-top whitespace-nowrap'
</script>

<template>
  <div class="overflow-x-auto">
    <table class="min-w-full border-collapse bg-(--ui-bg) text-sm">
      <thead>
        <tr>
          <th :class="th">車両</th>
          <th :class="th">乗務員</th>
          <th v-if="props.unassigned" :class="th">理由</th>
          <th :class="th">出庫 (デジタコ)</th>
          <th :class="th">帰庫 (デジタコ)</th>
          <th :class="th">運行の様子 (一番星)</th>
          <th :class="th" class="print:hidden">デジタコ</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key">
          <td :class="td">{{ row.vehicle }}</td>
          <td :class="td">{{ row.crew }}</td>
          <td v-if="props.unassigned" :class="td">{{ reasonOf(row) }}</td>
          <td v-if="row.spans.length" colspan="2" :class="td">
            <div v-for="(s, i) in row.spans" :key="i">{{ s }}</div>
          </td>
          <template v-else>
            <td :class="td">{{ row.garageOut }}</td>
            <td :class="td">{{ row.garageIn }}</td>
          </template>
          <td :class="td">
            <div v-for="(t, i) in row.trips" :key="i">{{ t }}</div>
          </td>
          <td :class="td" class="print:hidden">
            <div class="flex flex-wrap gap-1">
              <UButton
                v-for="l in row.links"
                :key="l.label"
                :to="l.url"
                target="_blank"
                :label="l.label"
                :icon="l.icon"
                size="xs"
                color="neutral"
                variant="outline"
              />
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
