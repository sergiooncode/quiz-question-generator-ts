<script setup lang="ts">
import { computed } from 'vue'
import type { FunnelStage, FunnelStep } from '../../api/analytics'
import { formatPercent, layoutFunnel } from '../../charts/funnel'

const props = defineProps<{
  steps: FunnelStep[]
  selected?: FunnelStage | null
}>()

const emit = defineEmits<{ select: [stage: FunnelStage, label: string] }>()

const layout = computed(() => layoutFunnel(props.steps))
</script>

<template>
  <svg
    class="funnel"
    :viewBox="`0 0 ${layout.width} ${layout.height}`"
    role="list"
    aria-label="Qualification funnel"
  >
    <g v-for="bar in layout.bars" :key="bar.label" role="listitem">
      <text class="label" x="0" :y="bar.y + layout.barHeight / 2" dominant-baseline="middle">{{ bar.label }}</text>
      <rect class="track" :x="layout.barX" :y="bar.y" :width="layout.width - layout.barX - 120" :height="layout.barHeight" rx="4" />
      <g
        v-if="bar.stage"
        class="bar clickable"
        :class="{ selected: selected === bar.stage, empty: bar.count === 0 }"
        :tabindex="bar.count > 0 ? 0 : -1"
        role="button"
        :aria-label="`${bar.label}: ${bar.count} questions`"
        @click="bar.count > 0 && emit('select', bar.stage!, bar.label)"
        @keydown.enter="bar.count > 0 && emit('select', bar.stage!, bar.label)"
      >
        <rect :x="layout.barX" :y="bar.y" :width="bar.width" :height="layout.barHeight" rx="4" />
      </g>
      <rect v-else class="bar" :x="layout.barX" :y="bar.y" :width="bar.width" :height="layout.barHeight" rx="4" />
      <text class="count" :x="layout.barX + bar.width + 8" :y="bar.y + layout.barHeight / 2" dominant-baseline="middle">
        {{ bar.count }} <tspan class="pct">{{ formatPercent(bar.keptOfStart) }}</tspan>
      </text>

      <g
        v-if="bar.drop"
        class="drop"
        :class="{ selected: selected === bar.drop.stage, empty: bar.drop.count === 0 }"
        :tabindex="bar.drop.count > 0 ? 0 : -1"
        role="button"
        :aria-label="`${bar.drop.count} ${bar.drop.label}`"
        @click="bar.drop.count > 0 && emit('select', bar.drop.stage, bar.drop.label)"
        @keydown.enter="bar.drop.count > 0 && emit('select', bar.drop.stage, bar.drop.label)"
      >
        <text :x="layout.barX" :y="bar.y - 9">
          −{{ bar.drop.count }} {{ bar.drop.label }}
          <tspan class="pct">· kept {{ formatPercent(bar.keptOfPrevious) }} of the step before</tspan>
        </text>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.funnel { width: 100%; max-width: 720px; height: auto; font-size: 13px; overflow: visible; }
.label { fill: var(--text); font-weight: 500; }
.track { fill: var(--border); fill-opacity: 0.35; }
.bar rect, rect.bar { fill: var(--accent); }
.clickable { cursor: pointer; outline: none; }
.clickable:hover rect { fill: var(--accent-hover); }
.clickable.selected rect, .clickable:focus-visible rect { stroke: var(--text); stroke-width: 2; }
.count { fill: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
.pct { fill: var(--muted); font-weight: 400; }
.drop { cursor: pointer; outline: none; }
.drop text { fill: var(--danger); font-size: 12px; }
.drop.empty { cursor: default; }
.drop.empty text { fill: var(--muted); }
.drop:hover text, .drop.selected text, .drop:focus-visible text { text-decoration: underline; }
</style>
