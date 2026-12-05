<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  fetchBandMatrix,
  fetchDrilldown,
  type Band,
  type BandMatrixCell,
  type DrilldownQuestion,
  type JudgedBand,
} from '../api/analytics'
import BandMatrix from './charts/BandMatrix.vue'
import QuestionDrilldown from './QuestionDrilldown.vue'

const matrix = ref<BandMatrixCell[] | null>(null)
const matrixError = ref<string | null>(null)

const selected = ref<{ targetBand: Band; judgedBand: JudgedBand } | null>(null)
const drilldown = ref<DrilldownQuestion[]>([])
const drilldownLoading = ref(false)
const drilldownError = ref<string | null>(null)

const title = (b: string) => (b === 'UNREVIEWED' ? 'unreviewed' : b.toLowerCase())
const drilldownTitle = computed(() =>
  selected.value
    ? `Asked for ${title(selected.value.targetBand)}, judged ${title(selected.value.judgedBand)}`
    : '',
)

async function loadMatrix() {
  try {
    matrix.value = await fetchBandMatrix()
  } catch (e) {
    matrixError.value = e instanceof Error ? e.message : String(e)
  }
}

async function select(cell: { targetBand: Band; judgedBand: JudgedBand }) {
  selected.value = cell
  drilldownLoading.value = true
  drilldownError.value = null
  try {
    drilldown.value = await fetchDrilldown(cell)
  } catch (e) {
    drilldownError.value = e instanceof Error ? e.message : String(e)
    drilldown.value = []
  } finally {
    drilldownLoading.value = false
  }
}

onMounted(loadMatrix)
</script>

<template>
  <h1>Quality</h1>
  <section class="chart">
    <h2>Requested band vs judged band</h2>
    <p class="hint">
      Rows are the band the generator was asked for; columns are the band the judge assigned.
      The outlined diagonal is a hit. Click a cell to see its questions.
    </p>
    <p v-if="matrixError" class="error">Could not load the matrix: {{ matrixError }}</p>
    <BandMatrix v-else-if="matrix" :cells="matrix" :selected="selected" @select="select" />
    <p v-else class="empty">Loading…</p>
  </section>

  <QuestionDrilldown
    v-if="selected"
    :title="drilldownTitle"
    :questions="drilldown"
    :loading="drilldownLoading"
    :error="drilldownError"
    @close="selected = null"
  />
</template>

<style scoped>
.chart { max-width: 720px; }
.hint { color: var(--muted); font-size: 14px; margin-bottom: 16px; }
.error { color: var(--danger); }
.empty { color: var(--muted); }
</style>
