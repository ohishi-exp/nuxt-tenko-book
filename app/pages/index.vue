<script setup lang="ts">
import { describeListFailure } from '@ohishi-exp/dtako-kit'
import { buildBookView, shiftDate, yesterdayJst, type BookView } from '~/utils/tenko-book-table'

// 1 日分の点呼簿 (営業所ごとの表 + 所属未確定)
const api = useTenkoBookApi()

const date = ref(yesterdayJst(new Date()))
const view = ref<BookView | null>(null)
const loading = ref(false)
const error = ref('')

let seq = 0
async function load() {
  const mySeq = ++seq
  const day = date.value
  loading.value = true
  error.value = ''
  try {
    // 対応表は「対応表に未登録」をどちら側かで分けるためだけに取る (失敗しても点呼簿は出す)
    const [book, sources] = await Promise.all([
      api.book(day),
      api.officeSources().then(r => r.sources, () => null),
    ])
    if (mySeq !== seq) return
    view.value = buildBookView(book, day, sources)
  }
  catch (e) {
    if (mySeq !== seq) return
    view.value = null
    error.value = describeListFailure(e, '「再読み込み」を押してください')
  }
  finally {
    if (mySeq === seq) loading.value = false
  }
}

function move(days: number) {
  date.value = shiftDate(date.value, days)
}

watch(date, (v) => {
  if (v) load()
})
onMounted(load)
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-baseline gap-x-4">
        <h1 class="text-xl font-bold">点呼簿</h1>
        <ULink to="/office-sources" class="text-sm text-(--ui-text-muted) underline">営業所の対応表</ULink>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton label="前日" icon="i-lucide-chevron-left" color="neutral" variant="outline" :disabled="loading || !date" @click="move(-1)" />
        <UInput v-model="date" type="date" aria-label="日付" />
        <UButton label="翌日" trailing-icon="i-lucide-chevron-right" color="neutral" variant="outline" :disabled="loading || !date" @click="move(1)" />
        <UButton
          label="再読み込み"
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="outline"
          :loading="loading"
          :disabled="loading"
          @click="load"
        />
      </div>
    </div>

    <UAlert v-if="error" color="error" icon="i-lucide-circle-alert" :title="error" />

    <p v-else-if="loading && !view" class="text-(--ui-text-muted)">読み込み中…</p>

    <template v-else-if="view">
      <UAlert
        v-for="n in view.notices"
        :key="n"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="n"
      />

      <p v-if="view.offices.length === 0 && view.unassigned.length === 0" class="text-(--ui-text-muted)">
        この日の記録はありません
      </p>

      <section v-for="o in view.offices" :key="o.key" class="space-y-2">
        <h2 class="text-lg font-bold">{{ o.heading }}</h2>
        <BookTable v-if="o.rows.length" :rows="o.rows" :has-normal="view.hasNormal" />
        <p v-else class="text-(--ui-text-muted)">この日の記録はありません</p>
      </section>

      <section v-if="view.unassigned.length" class="space-y-2">
        <h2 class="text-lg font-bold">所属未確定</h2>
        <div v-if="view.needsMapping" class="space-y-1">
          <p>
            <ULink to="/office-sources" class="text-(--ui-primary) underline">営業所の対応表を登録する</ULink>
          </p>
          <p class="text-sm text-(--ui-text-muted)">一番星の部門とデジタコの営業所の両方を登録すると、営業所の表に入ります。</p>
        </div>
        <BookTable :rows="view.unassigned" :has-normal="view.hasNormal" unassigned />
      </section>
    </template>
  </div>
</template>
