import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import Dashboard from './Dashboard.vue'

const stats = {
  total: 69,
  reviewed: 37,
  byDifficulty: {
    EXPERT: { total: 63, reviewed: 33 },
    ADVANCED: { total: 6, reviewed: 4 },
  },
}

function mockFetch(body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ json: () => Promise.resolve(body) })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Dashboard', () => {
  it('shows a loading state before stats arrive', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const wrapper = mount(Dashboard)
    expect(wrapper.text()).toContain('Loading...')
  })

  it('fetches /api/stats on mount', async () => {
    const fetchMock = mockFetch({ data: stats })
    mount(Dashboard)
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith('/api/stats')
  })

  it('renders totals and a section per difficulty with unreviewed counts', async () => {
    mockFetch({ data: stats })
    const wrapper = mount(Dashboard)
    await flushPromises()

    const values = wrapper.findAll('.stat-value').map((el) => el.text())
    // total, reviewed, then per band: total, reviewed, unreviewed
    expect(values).toEqual(['69', '37', '63', '33', '30', '6', '4', '2'])
    expect(wrapper.findAll('h2').map((el) => el.text())).toEqual(['EXPERT', 'ADVANCED'])
    expect(wrapper.text()).not.toContain('Loading...')
  })
})
