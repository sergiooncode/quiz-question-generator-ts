import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LengthBiasChart from './LengthBiasChart.vue'
import type { LengthBiasGroup } from '../../api/analytics'

const groups: LengthBiasGroup[] = [
  { group: 'ALL', measured: 69, longest: 23, middle: 35, shortest: 11, flagged: 12, medianRatio: 1 },
  { group: 'BEGINNER', measured: 0, longest: 0, middle: 0, shortest: 0, flagged: 0, medianRatio: null },
  { group: 'EXPERT', measured: 26, longest: 8, middle: 14, shortest: 4, flagged: 5, medianRatio: 1.02 },
  { group: 'ADVANCED', measured: 4, longest: 0, middle: 4, shortest: 0, flagged: 0, medianRatio: 1 },
]

describe('LengthBiasChart', () => {
  it('draws a row per group with flagged counts, and a dash for empty groups', () => {
    const wrapper = mount(LengthBiasChart, { props: { groups } })
    expect(wrapper.findAll('[role="listitem"]')).toHaveLength(4)
    expect(wrapper.find('[aria-label="All: 12 flagged of 69"]').text()).toBe('12 of 69')
    expect(wrapper.find('[aria-label="Beginner: 0 flagged of 0"]').text()).toBe('—')
    expect(wrapper.text()).toContain('33%')
  })

  it('emits the group and label when a flagged count is clicked or activated with Enter', async () => {
    const wrapper = mount(LengthBiasChart, { props: { groups } })
    await wrapper.find('[aria-label="Expert: 5 flagged of 26"]').trigger('click')
    await wrapper.find('[aria-label="All: 12 flagged of 69"]').trigger('keydown.enter')
    expect(wrapper.emitted('select')).toEqual([
      ['EXPERT', 'Expert'],
      ['ALL', 'All'],
    ])
  })

  it('ignores groups with nothing flagged and keeps them out of the tab order', async () => {
    const wrapper = mount(LengthBiasChart, { props: { groups } })
    const none = wrapper.find('[aria-label="Advanced: 0 flagged of 4"]')
    await none.trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(none.attributes('tabindex')).toBe('-1')
  })

  it('marks the selected group and draws the 25% marker', () => {
    const wrapper = mount(LengthBiasChart, { props: { groups, selected: 'EXPERT' } })
    expect(wrapper.find('[aria-label="Expert: 5 flagged of 26"]').classes()).toContain('selected')
    expect(wrapper.find('svg.length-bias line').exists()).toBe(true)
  })
})
