import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import FunnelChart from './FunnelChart.vue'
import type { FunnelStep } from '../../api/analytics'

const steps: FunnelStep[] = [
  { stage: 'stage0', entered: 69, stopped: 28 },
  { stage: 'review', entered: 41, stopped: 7 },
  { stage: 'stage2', entered: 34, stopped: 0 },
  { stage: 'fact_check', entered: 34, stopped: 5 },
  { stage: 'qualified', entered: 29, stopped: 29 },
]

describe('FunnelChart', () => {
  it('draws every milestone with counts and kept percentages', () => {
    const text = mount(FunnelChart, { props: { steps } }).text()
    expect(text).toContain('Generated')
    expect(text).toContain('69 100%')
    expect(text).toContain('29 42%')
    expect(text).toContain('−28 failed Stage 0')
  })

  it('emits the stage and label when a drop is clicked or activated with Enter', async () => {
    const wrapper = mount(FunnelChart, { props: { steps } })
    await wrapper.find('[aria-label="28 failed Stage 0"]').trigger('click')
    await wrapper.find('[aria-label="7 awaiting review"]').trigger('keydown.enter')
    await wrapper.find('[aria-label="Qualified: 29 questions"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([
      ['stage0', 'failed Stage 0'],
      ['review', 'awaiting review'],
      ['qualified', 'Qualified'],
    ])
  })

  it('does not emit for an empty drop and keeps it out of the tab order', async () => {
    const wrapper = mount(FunnelChart, { props: { steps } })
    const empty = wrapper.find('[aria-label="0 rejected by the judge"]')
    await empty.trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(empty.attributes('tabindex')).toBe('-1')
  })

  it('marks the selected stage', () => {
    const wrapper = mount(FunnelChart, { props: { steps, selected: 'stage0' } })
    expect(wrapper.find('[aria-label="28 failed Stage 0"]').classes()).toContain('selected')
  })
})
