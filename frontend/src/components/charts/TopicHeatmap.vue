<script setup lang="ts">
import { computed } from 'vue'
import type { Band, TopicBandResult } from '../../api/analytics'
import { layoutTopicHeatmap } from '../../charts/topic-heatmap'

const props = defineProps<{
  data: TopicBandResult
  selected?: { topic: string; band: Band } | null
}>()

const emit = defineEmits<{ select: [cell: { topic: string; band: Band }] }>()

const layout = computed(() => layoutTopicHeatmap(props.data))

const bandLabel = (b: string) => b.charAt(0) + b.slice(1).toLowerCase()
const flagLabel = { over: ', over-represented', under: ', under-represented' } as const

function isSelected(c: { topic: string; band: Band }) {
  return props.selected?.topic === c.topic && props.selected?.band === c.band
}

function select(c: { topic: string; band: Band; count: number }) {
  if (c.count > 0) emit('select', { topic: c.topic, band: c.band })
}
</script>

<template>
  <p v-if="layout.rows.length === 0" class="empty">No qualified questions with a judged band yet.</p>
  <svg
    v-else
    class="topic-heatmap"
    :viewBox="`0 0 ${layout.width} ${layout.height}`"
    role="grid"
    aria-label="Qualified questions by topic and judged band"
  >
    <text
      v-for="col in layout.columns"
      :key="col.band"
      class="col-label"
      :x="col.x"
      y="26"
      text-anchor="middle"
    >{{ bandLabel(col.band) }}</text>
    <text class="col-label" :x="layout.totalX" y="26" text-anchor="end">Total</text>

    <g v-for="row in layout.rows" :key="row.topic">
      <text class="row-label" x="0" :y="row.y" dominant-baseline="middle">
        <title>{{ row.topic }}</title>{{ row.label }}
      </text>
      <text class="row-total" :x="layout.totalX" :y="row.y" text-anchor="end" dominant-baseline="middle">{{ row.total }}</text>
    </g>

    <g
      v-for="cell in layout.cells"
      :key="`${cell.topic}-${cell.band}`"
      class="cell"
      :class="[cell.flag, { empty: cell.count === 0, selected: isSelected(cell) }]"
      role="gridcell"
      :tabindex="cell.count > 0 ? 0 : -1"
      :aria-label="`${cell.topic}, ${bandLabel(cell.band)}: ${cell.count} questions${cell.flag ? flagLabel[cell.flag] : ''}`"
      @click="select(cell)"
      @keydown.enter="select(cell)"
    >
      <rect class="cell-bg" :x="cell.x" :y="cell.y" :width="cell.width" :height="cell.height" rx="4" />
      <rect
        class="cell-fill"
        :x="cell.x"
        :y="cell.y"
        :width="cell.width"
        :height="cell.height"
        rx="4"
        :fill-opacity="cell.intensity"
      />
      <text
        class="cell-count"
        :class="{ inverted: cell.invertText }"
        :x="cell.x + cell.width / 2"
        :y="cell.y + cell.height / 2"
        text-anchor="middle"
        dominant-baseline="middle"
      >{{ cell.count || '' }}</text>
    </g>
  </svg>
</template>

<style scoped>
.topic-heatmap { width: 100%; max-width: 720px; height: auto; font-size: 13px; }
.col-label { fill: var(--text); font-weight: 500; }
.row-label { fill: var(--text); }
.row-total { fill: var(--muted); font-variant-numeric: tabular-nums; }
.cell { cursor: pointer; outline: none; }
.cell.empty { cursor: default; }
.cell-bg { fill: var(--border); fill-opacity: 0.35; }
.cell-fill { fill: var(--accent); }
.cell:not(.empty):hover .cell-fill { fill: var(--accent-hover); }
.cell.over .cell-bg { stroke: var(--danger); stroke-width: 2; }
.cell.under .cell-bg { stroke: var(--muted); stroke-width: 1.5; stroke-dasharray: 4 3; }
.cell.selected .cell-bg, .cell:focus-visible .cell-bg { stroke: var(--text); stroke-width: 3; stroke-dasharray: none; }
.cell-count { fill: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; pointer-events: none; }
.cell-count.inverted { fill: #fff; }
.empty { color: var(--muted); }
</style>
