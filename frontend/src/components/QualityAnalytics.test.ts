import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import QualityAnalytics from './QualityAnalytics.vue'

const matrix = [
  { targetBand: 'EXPERT', judgedBand: 'EXPERT', count: 26 },
  { targetBand: 'EXPERT', judgedBand: 'ADVANCED', count: 2 },
]
const funnel = [
  { stage: 'stage0', entered: 69, stopped: 28 },
  { stage: 'review', entered: 41, stopped: 7 },
  { stage: 'stage2', entered: 34, stopped: 3 },
  { stage: 'fact_check', entered: 31, stopped: 2 },
  { stage: 'qualified', entered: 29, stopped: 29 },
]
const topicBand = {
  topics: ['Climate', 'Rivers'],
  cells: [
    { topic: 'Climate', band: 'EXPERT', count: 2 },
    { topic: 'Rivers', band: 'ADVANCED', count: 1 },
  ],
}
const lengthBias = [
  { group: 'ALL', measured: 69, longest: 23, middle: 35, shortest: 11, flagged: 12, medianRatio: 1 },
  { group: 'BEGINNER', measured: 0, longest: 0, middle: 0, shortest: 0, flagged: 0, medianRatio: null },
  { group: 'INTERMEDIATE', measured: 0, longest: 0, middle: 0, shortest: 0, flagged: 0, medianRatio: null },
  { group: 'ADVANCED', measured: 8, longest: 4, middle: 1, shortest: 3, flagged: 2, medianRatio: 1.1 },
  { group: 'EXPERT', measured: 26, longest: 8, middle: 14, shortest: 4, flagged: 5, medianRatio: 1.02 },
  { group: 'UNREVIEWED', measured: 32, longest: 11, middle: 17, shortest: 4, flagged: 5, medianRatio: 1 },
]
const questions = [
  { id: 1, uuid: 'a', questionText: 'Which river…?', topic: 'Rivers', targetBand: 'EXPERT', judgedBand: 'ADVANCED', status: 'QUALIFIED', stoppedAt: 'qualified', lengthBias: { position: 'longest', ratio: 2.3, flagged: true } },
  { id: 2, uuid: 'b', questionText: 'Which desert…?', topic: 'Deserts', targetBand: 'EXPERT', judgedBand: 'ADVANCED', status: 'REJECTED', stoppedAt: 'stage2', lengthBias: null },
]

const ok = (data: unknown) => ({ ok: true, json: () => Promise.resolve({ data }) })
const fail = (status: number, error: string) => ({ ok: false, status, json: () => Promise.resolve({ error }) })

function stubApi(
  overrides: Partial<Record<'funnel' | 'matrix' | 'topicBand' | 'lengthBias' | 'questions', unknown>> = {},
) {
  const responses = {
    funnel: ok(funnel),
    matrix: ok(matrix),
    topicBand: ok(topicBand),
    lengthBias: ok(lengthBias),
    questions: ok(questions),
    ...overrides,
  }
  const fetchMock = vi.fn((url: string) => {
    if (url.startsWith('/api/analytics/length-bias')) return Promise.resolve(responses.lengthBias)
    if (url.startsWith('/api/analytics/questions')) return Promise.resolve(responses.questions)
    if (url.startsWith('/api/analytics/topic-band')) return Promise.resolve(responses.topicBand)
    if (url.startsWith('/api/analytics/funnel')) return Promise.resolve(responses.funnel)
    return Promise.resolve(responses.matrix)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountPage() {
  const wrapper = mount(QualityAnalytics)
  await flushPromises()
  return wrapper
}

afterEach(() => vi.unstubAllGlobals())

describe('QualityAnalytics', () => {
  it('loads and draws the funnel and the band matrix', async () => {
    const fetchMock = stubApi()
    const wrapper = await mountPage()
    expect(fetchMock).toHaveBeenCalledWith('/api/analytics/funnel')
    expect(fetchMock).toHaveBeenCalledWith('/api/analytics/band-matrix')
    expect(wrapper.text()).toContain('−28 failed Stage 0')
    expect(wrapper.findAll('.band-matrix [role="gridcell"]')).toHaveLength(20)
  })

  describe('funnel', () => {
    it('lists the questions that stopped at a clicked stage', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label="3 rejected by the judge"]').trigger('click')
      await flushPromises()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/questions?stoppedAt=stage2')
      expect(wrapper.text()).toContain('Stopped here: rejected by the judge')
      expect(wrapper.findAll('.drilldown li')).toHaveLength(2)
    })

    it('reloads split by requested band, and scopes the drill-down to it', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      await wrapper.find('select').setValue('BEGINNER')
      await flushPromises()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/funnel?targetBand=BEGINNER')

      await wrapper.find('[aria-label="Qualified: 29 questions"]').trigger('click')
      await flushPromises()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/questions?stoppedAt=qualified&targetBand=BEGINNER')
      expect(wrapper.text()).toContain('Qualified (asked for beginner)')
    })

    it('closes a funnel drill-down when the band changes', async () => {
      stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label="28 failed Stage 0"]').trigger('click')
      await flushPromises()
      expect(wrapper.find('.drilldown').exists()).toBe(true)
      await wrapper.find('select').setValue('EXPERT')
      await flushPromises()
      expect(wrapper.find('.drilldown').exists()).toBe(false)
    })

    it('shows a funnel error without hiding the matrix', async () => {
      stubApi({ funnel: fail(500, 'Internal server error') })
      const wrapper = await mountPage()
      expect(wrapper.text()).toContain('Could not load the funnel: Internal server error')
      expect(wrapper.findAll('.band-matrix [role="gridcell"]')).toHaveLength(20)
    })
  })

  describe('band matrix', () => {
    it('lists the questions behind a clicked cell', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label^="Target Expert, judged Advanced:"]').trigger('click')
      await flushPromises()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/questions?targetBand=EXPERT&judgedBand=ADVANCED')
      expect(wrapper.text()).toContain('Asked for expert, judged advanced')
      expect(wrapper.text()).toContain('Deserts · Rejected by judge')
    })

    it('keeps a matrix drill-down open when the funnel band changes', async () => {
      stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label^="Target Expert, judged Advanced:"]').trigger('click')
      await flushPromises()
      await wrapper.find('select').setValue('EXPERT')
      await flushPromises()
      expect(wrapper.find('.drilldown').exists()).toBe(true)
    })

    it('shows a matrix error', async () => {
      stubApi({ matrix: fail(500, 'Internal server error') })
      const wrapper = await mountPage()
      expect(wrapper.text()).toContain('Could not load the matrix: Internal server error')
    })
  })

  describe('topic heatmap', () => {
    it('loads qualified questions only', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/topic-band?status=qualified')
      expect(wrapper.findAll('.topic-heatmap [role="gridcell"]')).toHaveLength(8)
    })

    it('lists the qualified questions behind a clicked cell', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label^="Climate, Expert:"]').trigger('click')
      await flushPromises()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/questions?topic=Climate&band=EXPERT&status=qualified')
      expect(wrapper.text()).toContain('Climate, judged expert (qualified)')
      expect(wrapper.find('[aria-label^="Climate, Expert:"]').classes()).toContain('selected')
    })

    it('shows a heatmap error without hiding the other charts', async () => {
      stubApi({ topicBand: fail(500, 'Internal server error') })
      const wrapper = await mountPage()
      expect(wrapper.text()).toContain('Could not load topic coverage: Internal server error')
      expect(wrapper.findAll('.band-matrix [role="gridcell"]')).toHaveLength(20)
    })
  })

  describe('length bias', () => {
    it('loads and draws a bar per group', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/length-bias')
      expect(wrapper.findAll('.length-bias [role="listitem"]')).toHaveLength(6)
    })

    it('lists the flagged questions of a band, with how much longer the answer is', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label="Expert: 5 flagged of 26"]').trigger('click')
      await flushPromises()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/questions?lengthFlagged=true&judgedBand=EXPERT')
      expect(wrapper.text()).toContain('Correct answer gives itself away by length (expert)')
      expect(wrapper.text()).toContain('correct answer 2.3× the average wrong one')
    })

    it('drills into all flagged questions from the All row without a band filter', async () => {
      const fetchMock = stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label="All: 12 flagged of 69"]').trigger('click')
      await flushPromises()
      expect(fetchMock).toHaveBeenCalledWith('/api/analytics/questions?lengthFlagged=true')
    })

    it('shows an error without hiding the other charts', async () => {
      stubApi({ lengthBias: fail(500, 'Internal server error') })
      const wrapper = await mountPage()
      expect(wrapper.text()).toContain('Could not load length bias: Internal server error')
      expect(wrapper.findAll('.band-matrix [role="gridcell"]')).toHaveLength(20)
    })
  })

  describe('drill-down', () => {
    it('highlights only the selection in the chart it came from', async () => {
      stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label^="Target Expert, judged Advanced:"]').trigger('click')
      await flushPromises()
      expect(wrapper.find('[aria-label^="Target Expert, judged Advanced:"]').classes()).toContain('selected')
      expect(wrapper.findAll('.funnel .selected')).toHaveLength(0)

      await wrapper.find('[aria-label="28 failed Stage 0"]').trigger('click')
      await flushPromises()
      expect(wrapper.find('[aria-label="28 failed Stage 0"]').classes()).toContain('selected')
      expect(wrapper.findAll('.band-matrix .selected')).toHaveLength(0)
    })

    it('closes', async () => {
      stubApi()
      const wrapper = await mountPage()
      await wrapper.find('[aria-label="28 failed Stage 0"]').trigger('click')
      await flushPromises()
      await wrapper.find('.drilldown .close').trigger('click')
      expect(wrapper.find('.drilldown').exists()).toBe(false)
    })

    it('shows a drill-down error without losing the charts', async () => {
      stubApi({ questions: fail(400, 'stoppedAt: Invalid enum value') })
      const wrapper = await mountPage()
      await wrapper.find('[aria-label="28 failed Stage 0"]').trigger('click')
      await flushPromises()
      expect(wrapper.find('.drilldown .error').text()).toBe('stoppedAt: Invalid enum value')
      expect(wrapper.findAll('.band-matrix [role="gridcell"]')).toHaveLength(20)
    })
  })
})
