<script setup lang="ts">
import { computed } from 'vue'
import type { LengthBiasGroup } from '../../api/analytics'
import { formatShare, layoutLengthBias, type Segment } from '../../charts/length-bias'

const props = defineProps<{
  groups: LengthBiasGroup[]
  selected?: LengthBiasGroup['group'] | null
}>()

const emit = defineEmits<{ select: [group: LengthBiasGroup['group'], label: string] }>()

const layout = computed(() => layoutLengthBias(props.groups))

const SEGMENT_CLASS: Record<Segment, string> = {
  longest: 'fill-accent',
  middle: 'fill-line',
  shortest: 'fill-muted/50',
}
const SEGMENT_LABEL: Record<Segment, string> = {
  longest: 'Correct is longest',
  middle: 'In the middle',
  shortest: 'Correct is shortest',
}

function select(row: { group: LengthBiasGroup['group']; label: string; flagged: number }) {
  if (row.flagged > 0) emit('select', row.group, row.label)
}
</script>

<template>
  <div>
    <ul class="mb-2 flex flex-wrap gap-4 text-xs text-muted" aria-hidden="true">
      <li v-for="(label, seg) in SEGMENT_LABEL" :key="seg" class="flex items-center gap-1.5">
        <svg width="12" height="12"><rect width="12" height="12" rx="2" :class="SEGMENT_CLASS[seg]" /></svg>
        {{ label }}
      </li>
      <li class="flex items-center gap-1.5">
        <svg width="12" height="12"><line x1="6" y1="0" x2="6" y2="12" class="stroke-danger stroke-2 [stroke-dasharray:3_2]" /></svg>
        25%: unbiased share for "longest"
      </li>
    </ul>
    <svg
      class="length-bias h-auto w-full max-w-[720px] text-[13px]"
      :viewBox="`0 0 ${layout.width} ${layout.height}`"
      role="list"
      aria-label="Where the correct answer's length falls among the options"
    >
      <text class="fill-muted text-xs" :x="layout.sideX" y="14">Gives itself away</text>

      <g v-for="row in layout.rows" :key="row.group" role="listitem">
        <text
          class="fill-fg"
          :class="row.group === 'ALL' ? 'font-bold' : 'font-medium'"
          x="0"
          :y="row.y + layout.barHeight / 2"
          dominant-baseline="middle"
        >{{ row.label }}</text>

        <rect v-if="row.measured === 0" class="fill-line/35" :x="layout.barX" :y="row.y" :width="layout.barWidth" :height="layout.barHeight" rx="3" />
        <g v-else>
          <title>
            {{ row.label }}: correct answer longest in {{ formatShare(row.longestShare) }} of {{ row.measured }} questions
          </title>
          <rect
            v-for="seg in row.segments"
            :key="seg.segment"
            :class="SEGMENT_CLASS[seg.segment]"
            :x="seg.x"
            :y="row.y"
            :width="seg.width"
            :height="layout.barHeight"
          />
          <text
            v-if="row.segments[0].width > 30"
            class="pointer-events-none fill-white font-semibold tabular-nums"
            :x="row.segments[0].x + 6"
            :y="row.y + layout.barHeight / 2"
            dominant-baseline="middle"
          >{{ formatShare(row.longestShare) }}</text>
        </g>

        <g
          class="group outline-none"
          :class="[{ selected: selected === row.group, empty: row.flagged === 0 }, row.flagged > 0 ? 'cursor-pointer' : 'cursor-default']"
          role="button"
          :tabindex="row.flagged > 0 ? 0 : -1"
          :aria-label="`${row.label}: ${row.flagged} flagged of ${row.measured}`"
          @click="select(row)"
          @keydown.enter="select(row)"
        >
          <text
            :x="layout.sideX"
            :y="row.y + layout.barHeight / 2"
            dominant-baseline="middle"
            class="tabular-nums group-hover:underline group-focus-visible:underline"
            :class="[row.flagged > 0 ? 'fill-danger font-semibold' : 'fill-muted', { underline: selected === row.group }]"
          >
            {{ row.measured === 0 ? '—' : `${row.flagged} of ${row.measured}` }}
          </text>
        </g>
      </g>

      <line
        class="stroke-danger stroke-2 [stroke-dasharray:3_2]"
        :x1="layout.unbiasedX"
        :x2="layout.unbiasedX"
        :y1="layout.rows[0]?.y - 4"
        :y2="layout.height - 8"
      />
    </svg>
  </div>
</template>
