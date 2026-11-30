import { describe, it, expect } from 'vitest'
import { campaignTarget, batchSizes, MAX_TOPICS } from '../campaign-plan'

describe('campaignTarget', () => {
  it('multiplies weeks by posts per week', () => { expect(campaignTarget(4, 3)).toBe(12) })
  it('caps at the maximum', () => { expect(campaignTarget(8, 7)).toBe(MAX_TOPICS) })
  it('never goes below one', () => { expect(campaignTarget(0, 0)).toBe(1); expect(campaignTarget('x', 2)).toBe(1) })
})
describe('batchSizes', () => {
  it('splits into batches of at most 10', () => { expect(batchSizes(0, 25)).toEqual([10, 10, 5]) })
  it('only asks for what is missing', () => { expect(batchSizes(8, 12)).toEqual([4]) })
  it('asks for nothing when already at target', () => { expect(batchSizes(12, 12)).toEqual([]); expect(batchSizes(15, 12)).toEqual([]) })
})
