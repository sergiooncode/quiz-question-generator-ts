<script setup lang="ts">
import { computed } from 'vue'
import type { Band, BandMatrixCell, JudgedBand } from '../../api/analytics'
import { formatRate, layoutBandMatrix, type MatrixCellLayout } from '../../charts/band-matrix'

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

function select(cell: MatrixCellLayout) {
  if (cell.count > 0) emit('select', { targetBand: cell.targetBand, judgedBand: cell.judgedBand })
}

// State classes (hit, selected, empty, unreviewed) stay on the <g> as hooks for tests;
// these helpers turn them into Tailwind styling.
const FOCUS = 'group-focus-visible:stroke-fg group-focus-visible:stroke-[3]'

function outlineClass(cell: MatrixCellLayout) {
  if (isSelected(cell)) return 'stroke-fg stroke-[3]'
  return cell.isHit ? `stroke-success stroke-2 ${FOCUS}` : FOCUS
}

function fillClass(cell: MatrixCellLayout) {
  if (cell.judgedBand === 'UNREVIEWED') return 'fill-muted'
  return cell.count > 0 ? 'fill-accent group-hover:fill-accent-hover' : 'fill-accent'
}

function countClass(cell: MatrixCellLayout) {
  if (cell.count === 0) return 'fill-muted font-normal'
  return cell.invertText ? 'fill-white font-semibold' : 'fill-fg font-semibold'
}
</script>

<template>
  <svg
    class="band-matrix h-auto w-full max-w-[720px] text-[13px]"
    :viewBox="`0 0 ${layout.width} ${layout.height}`"
    role="grid"
    aria-label="Target band versus judged band"
  >
    <text class="fill-muted text-xs" :x="layout.columns[0].x" y="14">Judged band →</text>
    <text
      v-for="col in layout.columns"
      :key="col.band"
      class="fill-fg font-medium"
      :x="col.x"
      :y="38"
      text-anchor="middle"
    >{{ label(col.band) }}</text>
    <text class="fill-fg font-semibold" :x="layout.rateX" :y="38">Hit rate</text>

    <g v-for="row in layout.rows" :key="row.band">
      <text class="fill-fg font-medium" :x="8" :y="row.y" dominant-baseline="middle">{{ label(row.band) }}</text>
    </g>

    <g
      v-for="cell in layout.cells"
      :key="`${cell.targetBand}-${cell.judgedBand}`"
      class="group outline-none"
      :class="[
        { hit: cell.isHit, empty: cell.count === 0, selected: isSelected(cell), unreviewed: cell.judgedBand === 'UNREVIEWED' },
        cell.count > 0 ? 'cursor-pointer' : 'cursor-default',
      ]"
      role="gridcell"
      :tabindex="cell.count > 0 ? 0 : -1"
      :aria-label="`Target ${label(cell.targetBand)}, judged ${label(cell.judgedBand)}: ${cell.count} questions`"
      @click="select(cell)"
      @keydown.enter="select(cell)"
    >
      <rect :x="cell.x" :y="cell.y" :width="cell.size" :height="cell.size" rx="6" class="fill-line/35" :class="outlineClass(cell)" />
      <rect
        :x="cell.x"
        :y="cell.y"
        :width="cell.size"
        :height="cell.size"
        rx="6"
        :class="fillClass(cell)"
        :fill-opacity="cell.intensity"
      />
      <text
        class="pointer-events-none tabular-nums"
        :class="countClass(cell)"
        :x="cell.x + cell.size / 2"
        :y="cell.y + cell.size / 2"
        text-anchor="middle"
        dominant-baseline="middle"
      >{{ cell.count }}</text>
    </g>

    <text
      v-for="(rate, i) in layout.hitRates"
      :key="rate.targetBand"
      class="fill-fg tabular-nums"
      :x="layout.rateX"
      :y="layout.rows[i].y"
      dominant-baseline="middle"
    >{{ formatRate(rate) }}</text>
  </svg>
</template>
