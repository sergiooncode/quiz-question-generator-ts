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
    class="funnel h-auto w-full max-w-[720px] overflow-visible text-[13px]"
    :viewBox="`0 0 ${layout.width} ${layout.height}`"
    role="list"
    aria-label="Qualification funnel"
  >
    <g v-for="bar in layout.bars" :key="bar.label" role="listitem">
      <text class="fill-fg font-medium" x="0" :y="bar.y + layout.barHeight / 2" dominant-baseline="middle">{{ bar.label }}</text>
      <rect class="fill-line/35" :x="layout.barX" :y="bar.y" :width="layout.width - layout.barX - 120" :height="layout.barHeight" rx="4" />
      <g
        v-if="bar.stage"
        class="group outline-none"
        :class="[{ selected: selected === bar.stage, empty: bar.count === 0 }, bar.count > 0 ? 'cursor-pointer' : 'cursor-default']"
        :tabindex="bar.count > 0 ? 0 : -1"
        role="button"
        :aria-label="`${bar.label}: ${bar.count} questions`"
        @click="bar.count > 0 && emit('select', bar.stage!, bar.label)"
        @keydown.enter="bar.count > 0 && emit('select', bar.stage!, bar.label)"
      >
        <rect
          class="fill-accent group-hover:fill-accent-hover group-focus-visible:stroke-fg group-focus-visible:stroke-2"
          :class="{ 'stroke-fg stroke-2': selected === bar.stage }"
          :x="layout.barX"
          :y="bar.y"
          :width="bar.width"
          :height="layout.barHeight"
          rx="4"
        />
      </g>
      <rect v-else class="fill-accent" :x="layout.barX" :y="bar.y" :width="bar.width" :height="layout.barHeight" rx="4" />
      <text class="fill-fg font-semibold tabular-nums" :x="layout.barX + bar.width + 8" :y="bar.y + layout.barHeight / 2" dominant-baseline="middle">
        {{ bar.count }} <tspan class="fill-muted font-normal">{{ formatPercent(bar.keptOfStart) }}</tspan>
      </text>

      <g
        v-if="bar.drop"
        class="group outline-none"
        :class="[{ selected: selected === bar.drop.stage, empty: bar.drop.count === 0 }, bar.drop.count > 0 ? 'cursor-pointer' : 'cursor-default']"
        :tabindex="bar.drop.count > 0 ? 0 : -1"
        role="button"
        :aria-label="`${bar.drop.count} ${bar.drop.label}`"
        @click="bar.drop.count > 0 && emit('select', bar.drop.stage, bar.drop.label)"
        @keydown.enter="bar.drop.count > 0 && emit('select', bar.drop.stage, bar.drop.label)"
      >
        <text
          class="text-xs group-hover:underline group-focus-visible:underline"
          :class="[bar.drop.count === 0 ? 'fill-muted' : 'fill-danger', { underline: selected === bar.drop.stage }]"
          :x="layout.barX"
          :y="bar.y - 9"
        >
          −{{ bar.drop.count }} {{ bar.drop.label }}
          <tspan class="fill-muted">· kept {{ formatPercent(bar.keptOfPrevious) }} of the step before</tspan>
        </text>
      </g>
    </g>
  </svg>
</template>
