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
  <section class="drilldown" aria-live="polite">
    <header>
      <h2>{{ title }}</h2>
      <button type="button" class="close" @click="$emit('close')">Close</button>
    </header>
    <p v-if="loading" class="empty">Loading…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="questions.length === 0" class="empty">No questions.</p>
    <ul v-else>
      <li v-for="q in questions" :key="q.uuid">
        <span class="text">{{ q.questionText }}</span>
        <span class="meta">{{ q.topic }} · {{ STAGE_LABEL[q.stoppedAt] }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.drilldown { margin-top: 24px; max-width: 720px; }
header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.close { background: none; border: 1px solid var(--border); border-radius: var(--radius); color: var(--text); padding: 4px 10px; cursor: pointer; }
ul { list-style: none; border: 1px solid var(--border); border-radius: var(--radius); }
li { padding: 10px 14px; border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 2px; }
li:last-child { border-bottom: none; }
.text { font-size: 14px; }
.meta { font-size: 12px; color: var(--muted); }
.empty { color: var(--muted); }
.error { color: var(--danger); }
</style>
