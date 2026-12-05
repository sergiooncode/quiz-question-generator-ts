<script setup lang="ts">
import { computed } from 'vue'
import type { Band, BandMatrixCell, JudgedBand } from '../../api/analytics'
import { formatRate, layoutBandMatrix } from '../../charts/band-matrix'

const props = defineProps<{
  cells: BandMatrixCell[]
  selected?: { targetBand: Band; judgedBand: JudgedBand } | null
}>()

const emit = defineEmits<{
  select: [cell: { targetBand: Band; judgedBand: JudgedBand }]
}>()

const layout = computed(() => layoutBandMatrix(props.cells))

function isSelected(c: { targetBand: Band; judgedBand: JudgedBand }) {
  return props.selected?.targetBand === c.targetBand && props.selected?.judgedBand === c.judgedBand
}

function label(band: string) {
  return band === 'UNREVIEWED' ? 'Unreviewed' : band.charAt(0) + band.slice(1).toLowerCase()
}
</script>

<template>
  <svg
    class="band-matrix"
    :viewBox="`0 0 ${layout.width} ${layout.height}`"
    role="grid"
    aria-label="Target band versus judged band"
  >
    <text class="axis-title" :x="layout.columns[0].x" y="14">Judged band →</text>
    <text
      v-for="col in layout.columns"
      :key="col.band"
      class="col-label"
      :x="col.x"
      :y="38"
      text-anchor="middle"
    >{{ label(col.band) }}</text>
    <text class="col-label rate-label" :x="layout.rateX" :y="38">Hit rate</text>

    <g v-for="row in layout.rows" :key="row.band">
      <text class="row-label" :x="8" :y="row.y" dominant-baseline="middle">{{ label(row.band) }}</text>
    </g>

    <g
      v-for="cell in layout.cells"
      :key="`${cell.targetBand}-${cell.judgedBand}`"
      class="cell"
      :class="{ hit: cell.isHit, empty: cell.count === 0, selected: isSelected(cell), unreviewed: cell.judgedBand === 'UNREVIEWED' }"
      role="gridcell"
      :tabindex="cell.count > 0 ? 0 : -1"
      :aria-label="`Target ${label(cell.targetBand)}, judged ${label(cell.judgedBand)}: ${cell.count} questions`"
      @click="cell.count > 0 && emit('select', { targetBand: cell.targetBand, judgedBand: cell.judgedBand })"
      @keydown.enter="cell.count > 0 && emit('select', { targetBand: cell.targetBand, judgedBand: cell.judgedBand })"
    >
      <rect :x="cell.x" :y="cell.y" :width="cell.size" :height="cell.size" rx="6" class="cell-bg" />
      <rect
        :x="cell.x"
        :y="cell.y"
        :width="cell.size"
        :height="cell.size"
        rx="6"
        class="cell-fill"
        :fill-opacity="cell.intensity"
      />
      <text
        class="cell-count"
        :class="{ inverted: cell.invertText }"
        :x="cell.x + cell.size / 2"
        :y="cell.y + cell.size / 2"
        text-anchor="middle"
        dominant-baseline="middle"
      >{{ cell.count }}</text>
    </g>

    <text
      v-for="(rate, i) in layout.hitRates"
      :key="rate.targetBand"
      class="rate"
      :x="layout.rateX"
      :y="layout.rows[i].y"
      dominant-baseline="middle"
    >{{ formatRate(rate) }}</text>
  </svg>
</template>

<style scoped>
.band-matrix {
  width: 100%;
  max-width: 720px;
  height: auto;
  font-size: 13px;
}
.axis-title { fill: var(--muted); font-size: 12px; }
.col-label, .row-label { fill: var(--text); font-weight: 500; }
.rate-label { font-weight: 600; }
.rate { fill: var(--text); font-variant-numeric: tabular-nums; }
.cell { cursor: pointer; outline: none; }
.cell.empty { cursor: default; }
.cell-bg { fill: var(--border); fill-opacity: 0.35; }
.cell-fill { fill: var(--accent); }
.cell.unreviewed .cell-fill { fill: var(--muted); }
.cell.hit .cell-bg { stroke: var(--success); stroke-width: 2; }
.cell.selected .cell-bg, .cell:focus-visible .cell-bg { stroke: var(--text); stroke-width: 3; }
.cell:not(.empty):hover .cell-fill { fill: var(--accent-hover); }
.cell-count { fill: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; pointer-events: none; }
.cell-count.inverted { fill: #fff; }
.cell.empty .cell-count { fill: var(--muted); font-weight: 400; }
</style>
