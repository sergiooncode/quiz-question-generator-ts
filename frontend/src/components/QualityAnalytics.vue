<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import {
  BANDS,
  fetchBandMatrix,
  fetchDrilldown,
  fetchFunnel,
  fetchTopicBand,
  type Band,
  type BandMatrixCell,
  type DrilldownQuery,
  type DrilldownQuestion,
  type FunnelStage,
  type FunnelStep,
  type JudgedBand,
  type TopicBandResult,
} from '../api/analytics'
import BandMatrix from './charts/BandMatrix.vue'
import FunnelChart from './charts/FunnelChart.vue'
import TopicHeatmap from './charts/TopicHeatmap.vue'
import QuestionDrilldown from './QuestionDrilldown.vue'

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const lower = (b: string) => (b === 'UNREVIEWED' ? 'unreviewed' : b.toLowerCase())

// --- Funnel -----------------------------------------------------------------
const funnelBand = ref<Band | ''>('')
const funnel = ref<FunnelStep[] | null>(null)
const funnelError = ref<string | null>(null)

async function loadFunnel() {
  funnelError.value = null
  try {
    funnel.value = await fetchFunnel(funnelBand.value ? { targetBand: funnelBand.value } : {})
  } catch (e) {
    funnelError.value = errorText(e)
  }
}

// --- Band matrix --------------------------------------------------------------
const matrix = ref<BandMatrixCell[] | null>(null)
const matrixError = ref<string | null>(null)

async function loadMatrix() {
  try {
    matrix.value = await fetchBandMatrix()
  } catch (e) {
    matrixError.value = errorText(e)
  }
}

// --- Topic × band heatmap -------------------------------------------------------
const topicBand = ref<TopicBandResult | null>(null)
const topicBandError = ref<string | null>(null)

async function loadTopicBand() {
  try {
    topicBand.value = await fetchTopicBand({ status: 'qualified' })
  } catch (e) {
    topicBandError.value = errorText(e)
  }
}

// --- Shared drill-down ----------------------------------------------------------
type Selection =
  | { chart: 'funnel'; stage: FunnelStage; title: string; query: DrilldownQuery }
  | { chart: 'matrix'; cell: { targetBand: Band; judgedBand: JudgedBand }; title: string; query: DrilldownQuery }
  | { chart: 'heatmap'; cell: { topic: string; band: Band }; title: string; query: DrilldownQuery }

const selection = ref<Selection | null>(null)
const drilldown = ref<DrilldownQuestion[]>([])
const drilldownLoading = ref(false)
const drilldownError = ref<string | null>(null)

async function openDrilldown(next: Selection) {
  selection.value = next
  drilldownLoading.value = true
  drilldownError.value = null
  try {
    drilldown.value = await fetchDrilldown(next.query)
  } catch (e) {
    drilldownError.value = errorText(e)
    drilldown.value = []
  } finally {
    drilldownLoading.value = false
  }
}

function selectStage(stage: FunnelStage, label: string) {
  const band = funnelBand.value || undefined
  const scope = band ? ` (asked for ${lower(band)})` : ''
  const title = stage === 'qualified' ? `Qualified${scope}` : `Stopped here: ${label}${scope}`
  openDrilldown({ chart: 'funnel', stage, title, query: { stoppedAt: stage, targetBand: band } })
}

function selectCell(cell: { targetBand: Band; judgedBand: JudgedBand }) {
  openDrilldown({
    chart: 'matrix',
    cell,
    title: `Asked for ${lower(cell.targetBand)}, judged ${lower(cell.judgedBand)}`,
    query: cell,
  })
}

function selectTopicCell(cell: { topic: string; band: Band }) {
  openDrilldown({
    chart: 'heatmap',
    cell,
    title: `${cell.topic}, judged ${lower(cell.band)} (qualified)`,
    query: { topic: cell.topic, band: cell.band, status: 'qualified' },
  })
}

watch(funnelBand, () => {
  if (selection.value?.chart === 'funnel') selection.value = null
  loadFunnel()
})

onMounted(() => {
  loadFunnel()
  loadMatrix()
  loadTopicBand()
})
</script>

<template>
  <h1>Quality</h1>

  <section class="chart">
    <div class="chart-header">
      <h2>Qualification funnel</h2>
      <label class="filter">
        Requested band
        <select v-model="funnelBand">
          <option value="">All</option>
          <option v-for="b in BANDS" :key="b" :value="b">{{ b.charAt(0) + b.slice(1).toLowerCase() }}</option>
        </select>
      </label>
    </div>
    <p class="hint">
      How many questions survive each stage. Split by the band they were generated for, because questions
      that haven't been reviewed have no judged band. Click a red line or the Qualified bar to see its questions.
    </p>
    <p v-if="funnelError" class="error">Could not load the funnel: {{ funnelError }}</p>
    <FunnelChart
      v-else-if="funnel"
      :steps="funnel"
      :selected="selection?.chart === 'funnel' ? selection.stage : null"
      @select="selectStage"
    />
    <p v-else class="empty">Loading…</p>
  </section>

  <section class="chart">
    <h2>Requested band vs judged band</h2>
    <p class="hint">
      Rows are the band the generator was asked for; columns are the band the judge assigned.
      The outlined diagonal is a hit. Click a cell to see its questions.
    </p>
    <p v-if="matrixError" class="error">Could not load the matrix: {{ matrixError }}</p>
    <BandMatrix
      v-else-if="matrix"
      :cells="matrix"
      :selected="selection?.chart === 'matrix' ? selection.cell : null"
      @select="selectCell"
    />
    <p v-else class="empty">Loading…</p>
  </section>

  <section class="chart">
    <h2>Topic × band coverage</h2>
    <p class="hint">
      Qualified questions by topic and judged band, most crowded topics first. Empty cells show what to generate
      next. A red outline marks a cell well above an even spread; a dashed one, well below (once the bank is big
      enough for that to mean something). Click a cell to see its questions.
    </p>
    <p v-if="topicBandError" class="error">Could not load topic coverage: {{ topicBandError }}</p>
    <TopicHeatmap
      v-else-if="topicBand"
      :data="topicBand"
      :selected="selection?.chart === 'heatmap' ? selection.cell : null"
      @select="selectTopicCell"
    />
    <p v-else class="empty">Loading…</p>
  </section>

  <QuestionDrilldown
    v-if="selection"
    :title="selection.title"
    :questions="drilldown"
    :loading="drilldownLoading"
    :error="drilldownError"
    @close="selection = null"
  />
</template>

<style scoped>
.chart { max-width: 720px; margin-bottom: 40px; }
.chart-header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.filter { font-size: 13px; color: var(--muted); display: flex; gap: 8px; align-items: center; }
.filter select {
  background: var(--bg); color: var(--text); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 4px 8px; font: inherit;
}
.hint { color: var(--muted); font-size: 14px; margin-bottom: 16px; }
.error { color: var(--danger); }
.empty { color: var(--muted); }
</style>
