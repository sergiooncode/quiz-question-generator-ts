<script setup lang="ts">
import { ref } from 'vue'
import type { Question } from '../types'

const props = defineProps<{ question: Question }>()
const reviewing = ref(false)
const reviewError = ref<string | null>(null)
const review = ref(props.question.reviews?.[0] ?? null)

const labels = ['A', 'B', 'C', 'D']

async function runReview() {
  reviewing.value = true
  reviewError.value = null
  try {
    const res = await fetch(`/api/questions/${props.question.uuid}/review`, { method: 'POST' })
    const json = await res.json()
    if (!res.ok) {
      reviewError.value = json.error ?? `Review failed (${res.status})`
      return
    }
    review.value = json.data
  } catch {
    reviewError.value = 'Review failed — check your connection and try again.'
  } finally {
    reviewing.value = false
  }
}
</script>

<template>
  <div class="mb-3 rounded-lg border border-line p-4">
    <h3 class="mb-2 text-[15px] font-bold">{{ question.questionText }}</h3>
    <ul>
      <li
        v-for="(opt, i) in question.options"
        :key="i"
        class="py-1 text-sm"
        :class="{ 'font-semibold text-success': 'abcd'[i] === question.correctOption }"
      >
        {{ labels[i] }}. {{ opt }}
      </li>
    </ul>
    <div class="mt-2 text-[13px] text-muted">
      <span>{{ question.topic }}</span> &middot;
      <span class="inline-block rounded-xl bg-accent px-2 py-0.5 text-xs text-white">{{ question.targetDifficultyLabel }}</span>
      &middot; <span>{{ new Date(question.createdAt).toLocaleDateString() }}</span>
    </div>
    <div v-if="review" class="mt-2.5 rounded-lg border border-line p-2.5 text-[13px]">
      <div class="mb-1.5 flex items-center justify-between">
        <strong>Review</strong>
        <span
          class="rounded-xl px-2 py-0.5 text-xs font-semibold text-white"
          :class="review.isValid ? 'bg-success' : 'bg-danger'"
        >
          {{ review.isValid ? 'Valid' : 'Invalid' }}
        </span>
      </div>
      <div class="mb-1.5 text-muted">
        Score: <strong>{{ review.difficultyScore }}</strong> ({{ review.difficultyLabel }})
      </div>
      <div class="flex gap-3 text-xs text-muted">
        <span title="Accessibility of Knowledge">AK: {{ review.ak }}</span>
        <span title="Cognitive Load">CL: {{ review.cl }}</span>
        <span title="Obscurity of Distractors">OD: {{ review.od }}</span>
        <span title="Topic Specialization">TS: {{ review.ts }}</span>
      </div>
      <div v-if="review.topicMismatch" class="mt-1.5 text-xs text-danger">Topic mismatch detected</div>
      <ul v-if="review.styleViolations?.length" class="mt-1.5 list-disc pl-[18px] text-xs text-muted">
        <li v-for="(v, i) in review.styleViolations" :key="i">{{ v }}</li>
      </ul>
      <ul v-if="review.factualConcerns?.length" class="mt-1.5 list-disc pl-[18px] text-xs text-muted">
        <li v-for="(c, i) in review.factualConcerns" :key="i">{{ c }}</li>
      </ul>
      <details v-if="review.rawJudgeOutput" class="mt-2 text-xs text-muted">
        <summary class="cursor-pointer">Raw judge output</summary>
        <pre class="mt-1.5 overflow-x-auto rounded-lg bg-line p-2 break-words whitespace-pre-wrap">{{ JSON.stringify(review.rawJudgeOutput, null, 2) }}</pre>
      </details>
    </div>
    <div v-if="question.answerExplanation" class="mt-2.5 text-[13px] text-muted">
      <strong>Explanation:</strong> {{ question.answerExplanation }}
    </div>
    <ul v-if="question.answerSources?.length" class="mt-1 list-disc pl-[18px] text-xs text-muted">
      <li v-for="(source, i) in question.answerSources" :key="i" class="py-px">{{ source }}</li>
    </ul>
    <div v-if="reviewError" class="mt-2 text-[13px] text-danger">{{ reviewError }}</div>
    <button v-if="!review" class="btn mt-2" @click="runReview" :disabled="reviewing">
      {{ reviewing ? 'Reviewing...' : 'Review' }}
    </button>
  </div>
</template>
