<script setup lang="ts">
import type { DtakoLinkRow } from '~/utils/dtako-links'
import type { TenkoListItem } from '~/utils/tenko-book-table'

// 営業所 (または所属未確定) のその日の点呼を全部、時刻順に一覧するモーダル。
// 上にその日の行 (車番・乗務員) ごとのデジタコの画面 (日報・位置情報・日報を直す) へのリンク。
// 場所が空 (補った値を含む) の点呼には「場所を登録」、登録済みには「変更」(履歴と登録をやめるも)
defineProps<{
  title: string
  items: TenkoListItem[]
  links: DtakoLinkRow[]
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  /** 「場所を登録」「変更」が押された */
  location: [item: TenkoListItem]
}>()

const columns: { key: keyof TenkoListItem, label: string }[] = [
  { key: 'time', label: '時刻' },
  { key: 'crew', label: '乗務員' },
  { key: 'vehicle', label: '車両' },
  { key: 'kind', label: '点呼の種類' },
  { key: 'location', label: '場所' },
  { key: 'method', label: '方法' },
  { key: 'drunk', label: '酒気帯び' },
  { key: 'manager', label: '点呼執行者' },
]

const cell = 'border border-(--ui-border) px-2 py-1 text-left whitespace-nowrap'
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    description="その日の点呼を全部、時刻順に出します"
    :ui="{ overlay: 'print:hidden', content: 'print:hidden sm:max-w-4xl' }"
  >
    <template #body>
      <section v-if="links.length" class="mb-4 space-y-1">
        <h3 class="text-sm font-bold">デジタコの画面 (別タブで開きます)</h3>
        <div class="max-h-64 overflow-y-auto">
          <div v-for="row in links" :key="row.key" class="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-(--ui-border) py-1 text-sm">
            <span class="min-w-40">{{ row.vehicle }}</span>
            <span class="min-w-24">{{ row.crew }}</span>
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
        </div>
      </section>
      <p v-if="items.length === 0" class="text-(--ui-text-muted)">この日の点呼はありません</p>
      <div v-else class="overflow-x-auto">
        <table class="min-w-full border-collapse text-sm">
          <thead>
            <tr>
              <th v-for="c in columns" :key="c.key" :class="cell">{{ c.label }}</th>
              <th :class="cell" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.key">
              <td v-for="c in columns" :key="c.key" :class="cell">{{ item[c.key] }}</td>
              <td :class="cell">
                <UButton
                  v-if="item.locationRegistered"
                  icon="i-lucide-map-pin"
                  aria-label="場所を変更"
                  title="場所を変更"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  @click="emit('location', item)"
                />
                <UButton
                  v-else-if="item.locationBlank"
                  icon="i-lucide-map-pin"
                  aria-label="場所を登録"
                  title="場所を登録"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  square
                  @click="emit('location', item)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </UModal>
</template>
