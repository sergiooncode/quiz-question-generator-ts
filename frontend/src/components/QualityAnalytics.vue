<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import {
  BANDS,
  fetchBandMatrix,
  fetchDrilldown,
  fetchFunnel,
  fetchLengthBias,
  fetchTopicBand,
  type Band,
  type BandMatrixCell,
  type DrilldownQuery,
  type DrilldownQuestion,
  type FunnelStage,
  type FunnelStep,
  type JudgedBand,
  type LengthBiasGroup,
  type TopicBandResult,
} from '../api/analytics'
import BandMatrix from './charts/BandMatrix.vue'
import FunnelChart from './charts/FunnelChart.vue'
import LengthBiasChart from './charts/LengthBiasChart.vue'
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

// --- Answer-length bias ------------------------------------------------------------
const lengthBias = ref<LengthBiasGroup[] | null>(null)
const lengthBiasError = ref<string | null>(null)

async function loadLengthBias() {
  try {
    lengthBias.value = await fetchLengthBias()
  } catch (e) {
    lengthBiasError.value = errorText(e)
  }
}

// --- Shared drill-down ----------------------------------------------------------
type Selection =
  | { chart: 'funnel'; stage: FunnelStage; title: string; query: DrilldownQuery }
  | { chart: 'matrix'; cell: { targetBand: Band; judgedBand: JudgedBand }; title: string; query: DrilldownQuery }
  | { chart: 'heatmap'; cell: { topic: string; band: Band }; title: string; query: DrilldownQuery }
  | { chart: 'length'; group: LengthBiasGroup['group']; title: string; query: DrilldownQuery }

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

function selectLengthGroup(group: LengthBiasGroup['group'], label: string) {
  openDrilldown({
    chart: 'length',
    group,
    title: `Correct answer gives itself away by length (${label.toLowerCase()})`,
    query: { lengthFlagged: true, ...(group === 'ALL' ? {} : { judgedBand: group }) },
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
  loadLengthBias()
})
</script>

<template>
  <section class="mb-10 max-w-[720px]">
    <div class="flex items-baseline justify-between gap-3">
      <h2>Qualification funnel</h2>
      <label class="flex items-center gap-2 text-[13px] text-muted">
        Requested band
        <select v-model="funnelBand" class="field px-2 py-1">
          <option value="">All</option>
          <option v-for="b in BANDS" :key="b" :value="b">{{ b.charAt(0) + b.slice(1).toLowerCase() }}</option>
        </select>
      </label>
    </div>
    <p class="mb-4 text-sm text-muted">
      How many questions survive each stage. Split by the band they were generated for, because questions
      that haven't been reviewed have no judged band. Click a red line or the Qualified bar to see its questions.
    </p>
    <p v-if="funnelError" class="text-danger">Could not load the funnel: {{ funnelError }}</p>
    <FunnelChart
      v-else-if="funnel"
      :steps="funnel"
      :selected="selection?.chart === 'funnel' ? selection.stage : null"
      @select="selectStage"
    />
    <p v-else class="text-muted">Loading…</p>
  </section>

  <section class="mb-10 max-w-[720px]">
    <h2>Requested band vs judged band</h2>
    <p class="mb-4 text-sm text-muted">
      Rows are the band the generator was asked for; columns are the band the judge assigned.
      The outlined diagonal is a hit. Click a cell to see its questions.
    </p>
    <p v-if="matrixError" class="text-danger">Could not load the matrix: {{ matrixError }}</p>
    <BandMatrix
      v-else-if="matrix"
      :cells="matrix"
      :selected="selection?.chart === 'matrix' ? selection.cell : null"
      @select="selectCell"
    />
    <p v-else class="text-muted">Loading…</p>
  </section>

  <section class="mb-10 max-w-[720px]">
    <h2>Topic × band coverage</h2>
    <p class="mb-4 text-sm text-muted">
      Qualified questions by topic and judged band, most crowded topics first. Empty cells show what to generate
      next. A red outline marks a cell well above an even spread; a dashed one, well below (once the bank is big
      enough for that to mean something). Click a cell to see its questions.
    </p>
    <p v-if="topicBandError" class="text-danger">Could not load topic coverage: {{ topicBandError }}</p>
    <TopicHeatmap
      v-else-if="topicBand"
      :data="topicBand"
      :selected="selection?.chart === 'heatmap' ? selection.cell : null"
      @select="selectTopicCell"
    />
    <p v-else class="text-muted">Loading…</p>
  </section>

  <section class="mb-10 max-w-[720px]">
    <h2>Answer-length bias</h2>
    <p class="mb-4 text-sm text-muted">
      Where the correct answer's length falls among the four options, by judged band. If it's usually the longest,
      readers can guess it. A question is flagged when the correct answer is the longest and at least 1.5× the
      average wrong answer. Click a flagged count to see those questions.
    </p>
    <p v-if="lengthBiasError" class="text-danger">Could not load length bias: {{ lengthBiasError }}</p>
    <LengthBiasChart
      v-else-if="lengthBias"
      :groups="lengthBias"
      :selected="selection?.chart === 'length' ? selection.group : null"
      @select="selectLengthGroup"
    />
    <p v-else class="text-muted">Loading…</p>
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
