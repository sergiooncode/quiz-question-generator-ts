<script setup lang="ts">
import { computed } from 'vue'
import type { Band, TopicBandResult } from '../../api/analytics'
import { layoutTopicHeatmap, type HeatmapCell } from '../../charts/topic-heatmap'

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

function select(c: HeatmapCell) {
  if (c.count > 0) emit('select', { topic: c.topic, band: c.band })
}

// State classes (over, under, selected, empty) stay on the <g> as hooks for tests;
// this helper turns them into Tailwind styling.
const FOCUS = 'group-focus-visible:stroke-fg group-focus-visible:stroke-[3] group-focus-visible:[stroke-dasharray:none]'

function outlineClass(cell: HeatmapCell) {
  if (isSelected(cell)) return 'stroke-fg stroke-[3]'
  if (cell.flag === 'over') return `stroke-danger stroke-2 ${FOCUS}`
  if (cell.flag === 'under') return `stroke-muted stroke-[1.5] [stroke-dasharray:4_3] ${FOCUS}`
  return FOCUS
}
</script>

<template>
  <p v-if="layout.rows.length === 0" class="text-muted">No qualified questions with a judged band yet.</p>
  <svg
    v-else
    class="topic-heatmap h-auto w-full max-w-[720px] text-[13px]"
    :viewBox="`0 0 ${layout.width} ${layout.height}`"
    role="grid"
    aria-label="Qualified questions by topic and judged band"
  >
    <text
      v-for="col in layout.columns"
      :key="col.band"
      class="fill-fg font-medium"
      :x="col.x"
      y="26"
      text-anchor="middle"
    >{{ bandLabel(col.band) }}</text>
    <text class="fill-fg font-medium" :x="layout.totalX" y="26" text-anchor="end">Total</text>

    <g v-for="row in layout.rows" :key="row.topic">
      <text class="row-label fill-fg" x="0" :y="row.y" dominant-baseline="middle">
        <title>{{ row.topic }}</title>{{ row.label }}
      </text>
      <text class="row-total fill-muted tabular-nums" :x="layout.totalX" :y="row.y" text-anchor="end" dominant-baseline="middle">{{ row.total }}</text>
    </g>

    <g
      v-for="cell in layout.cells"
      :key="`${cell.topic}-${cell.band}`"
      class="group outline-none"
      :class="[cell.flag, { empty: cell.count === 0, selected: isSelected(cell) }, cell.count > 0 ? 'cursor-pointer' : 'cursor-default']"
      role="gridcell"
      :tabindex="cell.count > 0 ? 0 : -1"
      :aria-label="`${cell.topic}, ${bandLabel(cell.band)}: ${cell.count} questions${cell.flag ? flagLabel[cell.flag] : ''}`"
      @click="select(cell)"
      @keydown.enter="select(cell)"
    >
      <rect class="fill-line/35" :class="outlineClass(cell)" :x="cell.x" :y="cell.y" :width="cell.width" :height="cell.height" rx="4" />
      <rect
        :class="cell.count > 0 ? 'fill-accent group-hover:fill-accent-hover' : 'fill-accent'"
        :x="cell.x"
        :y="cell.y"
        :width="cell.width"
        :height="cell.height"
        rx="4"
        :fill-opacity="cell.intensity"
      />
      <text
        class="pointer-events-none font-semibold tabular-nums"
        :class="cell.invertText ? 'fill-white' : 'fill-fg'"
        :x="cell.x + cell.width / 2"
        :y="cell.y + cell.height / 2"
        text-anchor="middle"
        dominant-baseline="middle"
      >{{ cell.count || '' }}</text>
    </g>
  </svg>
</template>
