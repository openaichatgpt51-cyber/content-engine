import { describe, it, expect } from 'vitest'
import { chunk, buildXLookupUrl, mapXMetrics, describeXFailure } from '../x-analytics'

describe('buildXLookupUrl', () => {
  it('joins numeric ids and asks for public_metrics', () => {
    expect(buildXLookupUrl(['1', '2'])).toBe('https://api.twitter.com/2/tweets?ids=1,2&tweet.fields=public_metrics')
  })
  it('drops duplicates and non-numeric ids', () => {
    expect(buildXLookupUrl(['12', '12', 'abc', '', null, 34])).toContain('ids=12,34&')
  })
  it('returns null when there is nothing valid to look up', () => {
    expect(buildXLookupUrl([])).toBeNull()
    expect(buildXLookupUrl(['x'])).toBeNull()
    expect(buildXLookupUrl(undefined)).toBeNull()
  })
})

describe('mapXMetrics', () => {
  it('maps likes, replies, reposts+quotes and impressions', () => {
    expect(mapXMetrics({ public_metrics: { impression_count: 900, like_count: 12, reply_count: 3, retweet_count: 4, quote_count: 1 } }))
      .toEqual({ impressions: 900, reactions: 12, comments: 3, reposts: 5 })
  })
  it('treats missing fields as zero', () => {
    expect(mapXMetrics({ public_metrics: { like_count: 2 } })).toEqual({ impressions: 0, reactions: 2, comments: 0, reposts: 0 })
  })
  it('returns null when X returned no metrics (deleted or missing tweet)', () => {
    expect(mapXMetrics(undefined)).toBeNull()
    expect(mapXMetrics({})).toBeNull()
  })
})

describe('chunk', () => {
  it('splits into batches of the given size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunk([], 100)).toEqual([])
  })
})

describe('describeXFailure', () => {
  it('names the failures that matter', () => {
    expect(describeXFailure(401)).toBe('token_expired')
    expect(describeXFailure(402)).toBe('no_credits')
    expect(describeXFailure(403)).toBe('plan_forbids_reads')
    expect(describeXFailure(429)).toBe('rate_limited')
    expect(describeXFailure(500)).toBe('http_500')
  })
})
