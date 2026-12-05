import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TopicHeatmap from './TopicHeatmap.vue'
import type { TopicBandResult } from '../../api/analytics'

const data: TopicBandResult = {
  topics: ['Climate', 'Rivers'],
  cells: [
    { topic: 'Climate', band: 'BEGINNER', count: 0 },
    { topic: 'Climate', band: 'INTERMEDIATE', count: 0 },
    { topic: 'Climate', band: 'ADVANCED', count: 0 },
    { topic: 'Climate', band: 'EXPERT', count: 2 },
    { topic: 'Rivers', band: 'BEGINNER', count: 0 },
    { topic: 'Rivers', band: 'INTERMEDIATE', count: 0 },
    { topic: 'Rivers', band: 'ADVANCED', count: 1 },
    { topic: 'Rivers', band: 'EXPERT', count: 0 },
  ],
}

const cell = (w: ReturnType<typeof mount>, label: string) => w.find(`[aria-label^="${label}:"]`)

describe('TopicHeatmap', () => {
  it('draws a row per topic with totals, and a cell per band', () => {
    const wrapper = mount(TopicHeatmap, { props: { data } })
    expect(wrapper.findAll('[role="gridcell"]')).toHaveLength(8)
    expect(cell(wrapper, 'Climate, Expert').text()).toBe('2')
    expect(cell(wrapper, 'Climate, Beginner').text()).toBe('')
    expect(wrapper.findAll('.row-total').map((t) => t.text())).toEqual(['2', '1'])
  })

  it('shows the full topic name as a tooltip', () => {
    const wrapper = mount(TopicHeatmap, { props: { data } })
    expect(wrapper.findAll('.row-label title').map((t) => t.text())).toEqual(['Climate', 'Rivers'])
  })

  it('emits select for non-empty cells only', async () => {
    const wrapper = mount(TopicHeatmap, { props: { data } })
    await cell(wrapper, 'Rivers, Advanced').trigger('click')
    await cell(wrapper, 'Climate, Expert').trigger('keydown.enter')
    await cell(wrapper, 'Rivers, Beginner').trigger('click')
    expect(wrapper.emitted('select')).toEqual([[{ topic: 'Rivers', band: 'ADVANCED' }], [{ topic: 'Climate', band: 'EXPERT' }]])
    expect(cell(wrapper, 'Rivers, Beginner').attributes('tabindex')).toBe('-1')
  })

  it('marks the selected cell and announces spread flags', () => {
    const crowded: TopicBandResult = {
      topics: ['Rivers', 'Deserts'],
      cells: [
        { topic: 'Rivers', band: 'EXPERT', count: 30 },
        { topic: 'Rivers', band: 'BEGINNER', count: 8 },
        { topic: 'Rivers', band: 'INTERMEDIATE', count: 8 },
        { topic: 'Rivers', band: 'ADVANCED', count: 8 },
        { topic: 'Deserts', band: 'EXPERT', count: 1 },
        { topic: 'Deserts', band: 'BEGINNER', count: 8 },
        { topic: 'Deserts', band: 'INTERMEDIATE', count: 8 },
        { topic: 'Deserts', band: 'ADVANCED', count: 8 },
      ],
    }
    const wrapper = mount(TopicHeatmap, { props: { data: crowded, selected: { topic: 'Rivers', band: 'BEGINNER' } } })
    expect(cell(wrapper, 'Rivers, Expert').classes()).toContain('over')
    expect(cell(wrapper, 'Rivers, Expert').attributes('aria-label')).toContain('over-represented')
    expect(cell(wrapper, 'Deserts, Expert').classes()).toContain('under')
    expect(cell(wrapper, 'Rivers, Beginner').classes()).toContain('selected')
  })

  it('says so when there is nothing to show', () => {
    const wrapper = mount(TopicHeatmap, { props: { data: { topics: [], cells: [] } } })
    expect(wrapper.text()).toContain('No qualified questions')
    expect(wrapper.find('svg').exists()).toBe(false)
  })
})
