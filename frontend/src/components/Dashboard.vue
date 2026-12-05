<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { BANDS } from '../api/analytics'
import QualityAnalytics from './QualityAnalytics.vue'

interface Stats {
  total: number
  reviewed: number
  byDifficulty: Record<string, { total: number; reviewed: number }>
}

const stats = ref<Stats | null>(null)

async function fetchStats() {
  const res = await fetch('/api/stats')
  const json = await res.json()
  stats.value = json.data
}

/** One row for the whole bank, then one per band in band order (zeros included). */
const rows = computed(() => {
  if (!stats.value) return []
  const s = stats.value
  return [
    { label: 'All bands', total: s.total, reviewed: s.reviewed, isTotal: true },
    ...BANDS.map((band) => {
      const d = s.byDifficulty[band] ?? { total: 0, reviewed: 0 }
      return { label: band.charAt(0) + band.slice(1).toLowerCase(), total: d.total, reviewed: d.reviewed, isTotal: false }
    }),
  ]
})

onMounted(fetchStats)
</script>

<template>
  <h1>Dashboard</h1>

  <section class="mb-10 max-w-[520px]">
    <h2>Question bank</h2>
    <table v-if="stats" class="w-full border-collapse text-sm">
      <thead>
        <tr class="text-xs font-medium text-muted">
          <th scope="col" class="border-b border-line px-3 py-1.5 text-left font-medium">Requested band</th>
          <th scope="col" class="border-b border-line px-3 py-1.5 text-right font-medium">Questions</th>
          <th scope="col" class="border-b border-line px-3 py-1.5 text-right font-medium">Reviewed</th>
          <th scope="col" class="border-b border-line px-3 py-1.5 text-right font-medium">Unreviewed</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.label"
          :class="[{ total: row.isTotal, zero: row.total === 0 }, row.isTotal ? 'font-bold' : '', row.total === 0 ? 'text-muted' : '']"
        >
          <th scope="row" class="border-b border-line px-3 py-1.5 text-left" :class="row.isTotal ? 'font-bold' : 'font-medium'">{{ row.label }}</th>
          <td class="border-b border-line px-3 py-1.5 text-right tabular-nums">{{ row.total }}</td>
          <td class="border-b border-line px-3 py-1.5 text-right tabular-nums">{{ row.reviewed }}</td>
          <td class="border-b border-line px-3 py-1.5 text-right tabular-nums">{{ row.total - row.reviewed }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="text-muted">Loading...</p>
  </section>

  <QualityAnalytics />
</template>
