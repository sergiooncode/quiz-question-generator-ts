import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Dashboard from './Dashboard.vue'

const stats = {
  total: 69,
  reviewed: 37,
  byDifficulty: {
    EXPERT: { total: 64, reviewed: 32 },
    ADVANCED: { total: 5, reviewed: 5 },
  },
}

function mockFetch(body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ json: () => Promise.resolve(body) })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** The charts have their own tests; stub them so only the summary is under test here. */
const mountDashboard = () => mount(Dashboard, { global: { stubs: { QualityAnalytics: true } } })

const rowText = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll('tbody tr').map((tr) => tr.findAll('th, td').map((c) => c.text()))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Dashboard', () => {
  it('shows a loading state before stats arrive', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const wrapper = mountDashboard()
    expect(wrapper.text()).toContain('Loading...')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('fetches /api/stats on mount', async () => {
    const fetchMock = mockFetch({ data: stats })
    mountDashboard()
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/stats')
  })

  it('summarises the bank in one table: totals first, then every band in order', async () => {
    mockFetch({ data: stats })
    const wrapper = mountDashboard()
    await flushPromises()
    expect(rowText(wrapper)).toEqual([
      ['All bands', '69', '37', '32'],
      ['Beginner', '0', '0', '0'],
      ['Intermediate', '0', '0', '0'],
      ['Advanced', '5', '5', '0'],
      ['Expert', '64', '32', '32'],
    ])
    expect(wrapper.text()).not.toContain('Loading...')
  })

  it('emphasises the totals row and mutes empty bands', async () => {
    mockFetch({ data: stats })
    const wrapper = mountDashboard()
    await flushPromises()
    const rows = wrapper.findAll('tbody tr')
    expect(rows[0].classes()).toContain('total')
    expect(rows[1].classes()).toContain('zero')
    expect(rows[4].classes()).not.toContain('zero')
  })

  it('shows the quality charts below the summary', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const wrapper = mountDashboard()
    expect(wrapper.findComponent({ name: 'QualityAnalytics' }).exists()).toBe(true)
    const html = wrapper.html()
    expect(html.indexOf('Question bank')).toBeLessThan(html.indexOf('quality-analytics-stub'))
  })
})
