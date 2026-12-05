import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import QualityAnalytics from './QualityAnalytics.vue'

const matrix = [
  { targetBand: 'EXPERT', judgedBand: 'EXPERT', count: 26 },
  { targetBand: 'EXPERT', judgedBand: 'ADVANCED', count: 2 },
]
const questions = [
  { id: 1, uuid: 'a', questionText: 'Which river…?', topic: 'Rivers', targetBand: 'EXPERT', judgedBand: 'ADVANCED', status: 'QUALIFIED', stoppedAt: 'qualified' },
  { id: 2, uuid: 'b', questionText: 'Which desert…?', topic: 'Deserts', targetBand: 'EXPERT', judgedBand: 'ADVANCED', status: 'REJECTED', stoppedAt: 'stage2' },
]

const ok = (data: unknown) => ({ ok: true, json: () => Promise.resolve({ data }) })

function stubApi(drilldown: unknown = ok(questions)) {
  const fetchMock = vi.fn((url: string) =>
    Promise.resolve(url.startsWith('/api/analytics/questions') ? drilldown : ok(matrix)),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('QualityAnalytics', () => {
  it('loads and draws the band matrix', async () => {
    const fetchMock = stubApi()
    const wrapper = mount(QualityAnalytics)
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/analytics/band-matrix')
    expect(wrapper.findAll('[role="gridcell"]')).toHaveLength(20)
  })

  it('lists the questions behind a clicked cell', async () => {
    const fetchMock = stubApi()
    const wrapper = mount(QualityAnalytics)
    await flushPromises()

    await wrapper.find('[aria-label^="Target Expert, judged Advanced:"]').trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/analytics/questions?targetBand=EXPERT&judgedBand=ADVANCED')
    expect(wrapper.text()).toContain('Asked for expert, judged advanced')
    expect(wrapper.findAll('.drilldown li')).toHaveLength(2)
    expect(wrapper.text()).toContain('Deserts · Rejected by judge')
  })

  it('closes the drill-down', async () => {
    stubApi()
    const wrapper = mount(QualityAnalytics)
    await flushPromises()
    await wrapper.find('[aria-label^="Target Expert, judged Advanced:"]').trigger('click')
    await flushPromises()
    await wrapper.find('.drilldown .close').trigger('click')
    expect(wrapper.find('.drilldown').exists()).toBe(false)
  })

  it('shows API errors instead of failing silently', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: () => Promise.resolve({ error: 'Internal server error' }) }))
    const wrapper = mount(QualityAnalytics)
    await flushPromises()
    expect(wrapper.text()).toContain('Could not load the matrix: Internal server error')
  })

  it('shows a drill-down error without losing the chart', async () => {
    stubApi({ ok: false, status: 400, json: () => Promise.resolve({ error: 'stoppedAt: Invalid enum value' }) })
    const wrapper = mount(QualityAnalytics)
    await flushPromises()
    await wrapper.find('[aria-label^="Target Expert, judged Expert:"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.drilldown .error').text()).toBe('stoppedAt: Invalid enum value')
    expect(wrapper.findAll('[role="gridcell"]')).toHaveLength(20)
  })
})
