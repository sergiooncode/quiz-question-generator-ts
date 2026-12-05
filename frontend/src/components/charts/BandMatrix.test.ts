import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import BandMatrix from './BandMatrix.vue'
import type { BandMatrixCell } from '../../api/analytics'

const cells: BandMatrixCell[] = [
  { targetBand: 'EXPERT', judgedBand: 'EXPERT', count: 26 },
  { targetBand: 'EXPERT', judgedBand: 'ADVANCED', count: 4 },
  { targetBand: 'EXPERT', judgedBand: 'UNREVIEWED', count: 32 },
]

const findCell = (wrapper: ReturnType<typeof mount>, target: string, judged: string) =>
  wrapper.find(`[aria-label^="Target ${target}, judged ${judged}:"]`)

describe('BandMatrix', () => {
  it('draws 20 cells with their counts and the hit rates', () => {
    const wrapper = mount(BandMatrix, { props: { cells } })
    expect(wrapper.findAll('[role="gridcell"]')).toHaveLength(20)
    expect(findCell(wrapper, 'Expert', 'Expert').text()).toBe('26')
    expect(wrapper.text()).toContain('87% (26/30)')
    expect(wrapper.text()).toContain('Unreviewed')
  })

  it('emits select when a non-empty cell is clicked or activated with Enter', async () => {
    const wrapper = mount(BandMatrix, { props: { cells } })
    await findCell(wrapper, 'Expert', 'Advanced').trigger('click')
    await findCell(wrapper, 'Expert', 'Unreviewed').trigger('keydown.enter')
    expect(wrapper.emitted('select')).toEqual([
      [{ targetBand: 'EXPERT', judgedBand: 'ADVANCED' }],
      [{ targetBand: 'EXPERT', judgedBand: 'UNREVIEWED' }],
    ])
  })

  it('ignores clicks on empty cells and keeps them out of the tab order', async () => {
    const wrapper = mount(BandMatrix, { props: { cells } })
    const empty = findCell(wrapper, 'Beginner', 'Beginner')
    await empty.trigger('click')
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(empty.attributes('tabindex')).toBe('-1')
    expect(findCell(wrapper, 'Expert', 'Expert').attributes('tabindex')).toBe('0')
  })

  it('highlights the selected cell and the diagonal', () => {
    const wrapper = mount(BandMatrix, {
      props: { cells, selected: { targetBand: 'EXPERT', judgedBand: 'ADVANCED' } },
    })
    expect(findCell(wrapper, 'Expert', 'Advanced').classes()).toContain('selected')
    expect(findCell(wrapper, 'Expert', 'Expert').classes()).toContain('hit')
    expect(findCell(wrapper, 'Expert', 'Expert').classes()).not.toContain('selected')
  })
})
