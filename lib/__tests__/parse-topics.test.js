import { describe, it, expect } from 'vitest'
import { parseTopics } from '../parse-topics'

const T = n => `Topic number ${n} about exercise and blood pressure`
describe('parseTopics', () => {
  it('reads {"topics":[...]}', () => {
    expect(parseTopics(JSON.stringify({ topics: [T(1), T(2), T(3)] }))).toHaveLength(3)
  })
  it('reads a bare array', () => { expect(parseTopics(JSON.stringify([T(1), T(2)]))).toHaveLength(2) })
  it('reads ALL values of a keyed object (the bug that returned one topic)', () => {
    const o = { topic1: T(1), topic2: T(2), topic3: T(3), topic4: T(4) }
    expect(parseTopics(JSON.stringify(o))).toHaveLength(4)
  })
  it('reads an array of objects with topic/title', () => {
    expect(parseTopics(JSON.stringify({ topics: [{ topic: T(1) }, { title: T(2) }] }))).toHaveLength(2)
  })
  it('splits one numbered string', () => {
    expect(parseTopics(JSON.stringify({ topics: `1. ${T(1)}\n2) ${T(2)}` }))).toEqual([T(1), T(2)])
  })
  it('drops short junk and duplicates', () => {
    expect(parseTopics(JSON.stringify({ topics: [T(1), T(1).toUpperCase(), 'short'] }))).toHaveLength(1)
  })
  it('throws on invalid JSON', () => { expect(() => parseTopics('not json')).toThrow() })
})
