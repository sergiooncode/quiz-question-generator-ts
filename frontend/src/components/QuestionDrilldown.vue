<script setup lang="ts">
import type { DrilldownQuestion } from '../api/analytics'

defineProps<{
  title: string
  questions: DrilldownQuestion[]
  loading: boolean
  error?: string | null
}>()

defineEmits<{ close: [] }>()

const STAGE_LABEL: Record<DrilldownQuestion['stoppedAt'], string> = {
  stage0: 'Failed Stage 0',
  review: 'Awaiting review',
  stage2: 'Rejected by judge',
  fact_check: 'Fact check',
  qualified: 'Qualified',
}
</script>

<template>
  <section class="drilldown mt-6 max-w-[720px]" aria-live="polite">
    <header class="flex items-baseline justify-between gap-3">
      <h2>{{ title }}</h2>
      <button type="button" class="close btn-secondary" @click="$emit('close')">Close</button>
    </header>
    <p v-if="loading" class="text-muted">Loading…</p>
    <p v-else-if="error" class="error text-danger">{{ error }}</p>
    <p v-else-if="questions.length === 0" class="text-muted">No questions.</p>
    <ul v-else class="rounded-lg border border-line">
      <li v-for="q in questions" :key="q.uuid" class="flex flex-col gap-0.5 border-b border-line px-3.5 py-2.5 last:border-b-0">
        <span class="text-sm">{{ q.questionText }}</span>
        <span class="text-xs text-muted">
          {{ q.topic }} · {{ STAGE_LABEL[q.stoppedAt] }}
          <template v-if="q.lengthBias?.flagged">
            · <span class="text-danger">correct answer {{ q.lengthBias.ratio.toFixed(1) }}× the average wrong one</span>
          </template>
        </span>
      </li>
    </ul>
  </section>
</template>
