import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  readMeasuredTtfb,
  hasMeasuredTtfb,
  pagePathOfUrl,
  measuredSamples,
  calculateStats as ttfbStats,
  evaluatePageTtfb,
  judgeMeasuredTtfb,
  getUrlDistribution,
} from '@/domain/ttfb'
import {
  aggregateByPagePath,
  buildPageTtfbAcceptance,
} from '@/api/local-service'
import { resetModule } from '@/api/local-service'
import {
  listReleaseReviews,
  claimAndCheckout,
  evidenceForSignedReview,
  resetReleaseReviews,
} from '@/api/review-service'
import type { EntryRow } from '@/data/types'

function row(partial: Partial<EntryRow> & Pick<EntryRow, 'id' | '请求URL'>): EntryRow {
  return {
    status: '草稿',
    pending: true,
    abnormal: false,
    'TTFB毫秒': '',
    '服务响应': '200',
    '登记编号': `T-${partial.id}`,
    '负责人': '测试',
    '生效版本': 'v1',
    '附注': '',
    ...partial,
  }
}

test('readMeasuredTtfb: 真实0是有效样本，空值/缺字段是未测(null)', () => {
  assert.equal(readMeasuredTtfb('0'), 0)
  assert.equal(readMeasuredTtfb(0), 0)
  assert.equal(readMeasuredTtfb('120'), 120)
  assert.equal(readMeasuredTtfb(''), null)
  assert.equal(readMeasuredTtfb(undefined), null)
  assert.equal(readMeasuredTtfb(null), null)
  assert.equal(readMeasuredTtfb('abc'), null)
  assert.equal(readMeasuredTtfb('-1'), null)

  const measuredZero = row({ id: 1, '请求URL': '/report', 'TTFB毫秒': '0' })
  const unmeasured = row({ id: 2, '请求URL': '/unmeasured', 'TTFB毫秒': '' })
  assert.equal(hasMeasuredTtfb(measuredZero), true)
  assert.equal(hasMeasuredTtfb(unmeasured), false)
})

test('pagePathOfUrl: /report 与 /unmeasured 各自归桶，不混页', () => {
  assert.equal(pagePathOfUrl('/report'), '/report')
  assert.equal(pagePathOfUrl('/report?x=1'), '/report')
  assert.equal(pagePathOfUrl('https://example.com/unmeasured'), '/unmeasured')
  assert.equal(pagePathOfUrl(''), '未知')
})

test('calculateStats: 未测记录不进数值统计，真实0仍参与且计入快速请求', () => {
  const rows = [
    row({ id: 1, '请求URL': '/report', 'TTFB毫秒': '0' }),
    row({ id: 2, '请求URL': '/report', 'TTFB毫秒': '0' }),
    row({ id: 3, '请求URL': '/unmeasured', 'TTFB毫秒': '' }),
    row({ id: 4, '请求URL': '/api/x', 'TTFB毫秒': '1200' }),
  ]
  const stats = ttfbStats(rows)
  assert.equal(stats.totalRequests, 4)
  assert.equal(stats.measuredRequests, 3)
  assert.equal(stats.unmeasuredRequests, 1)
  assert.equal(stats.avgTtfb, 400) // (0+0+1200)/3
  assert.equal(stats.medianTtfb, 0)
  assert.equal(stats.fastRequests, 2) // 两个真实0
  assert.equal(stats.slowRequests, 1)
})

test('阈值判定: 真实测为0的样本有资格参加判定且达标；未测不给结论', () => {
  assert.equal(judgeMeasuredTtfb(0, 800), '达标')
  assert.equal(judgeMeasuredTtfb(800, 800), '达标')
  assert.equal(judgeMeasuredTtfb(801, 800), '未达标')

  const rows = [
    row({ id: 1, '请求URL': '/report', 'TTFB毫秒': '0' }),
    row({ id: 2, '请求URL': '/unmeasured', 'TTFB毫秒': '' }),
  ]
  const acceptance = evaluatePageTtfb(rows, 800)
  const byPath = new Map(acceptance.map((a) => [a.pagePath, a]))
  assert.equal(byPath.get('/report')?.verdict, '达标')
  assert.equal(byPath.get('/report')?.avgTtfb, 0)
  assert.equal(byPath.get('/report')?.sampleCount, 1)
  // 未测页面根本不在 evaluatePageTtfb 的结果里（没有样本就没有页面键）
  assert.equal(byPath.has('/unmeasured'), false)
})

test('getUrlDistribution: 无测量URL的均值为null而不是0', () => {
  const rows = [
    row({ id: 1, '请求URL': '/unmeasured', 'TTFB毫秒': '' }),
    row({ id: 2, '请求URL': '/report', 'TTFB毫秒': '0' }),
  ]
  const dist = getUrlDistribution(rows)
  const byUrl = new Map(dist.map((d) => [d.url, d]))
  assert.equal(byUrl.get('/unmeasured')?.avgTtfb, null)
  assert.equal(byUrl.get('/unmeasured')?.measuredCount, 0)
  assert.equal(byUrl.get('/report')?.avgTtfb, 0)
  assert.equal(byUrl.get('/report')?.measuredCount, 1)
})

test('聚合(seed): /report 显示真实0ms且达标，/unmeasured 无样本显示未测·待核', () => {
  resetModule('ttfb')
  resetModule('timeline')
  const agg = aggregateByPagePath()
  const byPath = new Map(agg.map((a) => [a.pagePath, a]))

  const report = byPath.get('/report')
  assert.ok(report, '聚合中应有 /report')
  assert.equal(report!.ttfbAvg, 0)
  assert.equal(report!.ttfbSampleCount, 1)
  assert.equal(report!.ttfbVerdict, '达标')

  const unmeasured = byPath.get('/unmeasured')
  assert.ok(unmeasured, '聚合中应有 /unmeasured（来自加载序列页面）')
  assert.equal(unmeasured!.ttfbAvg, null)
  assert.equal(unmeasured!.ttfbSampleCount, 0)
  assert.equal(unmeasured!.ttfbVerdict, '待核')
})

test('验收证据视图: /report 带有效零证据，/unmeasured 空证据待核', () => {
  resetModule('ttfb')
  resetModule('timeline')
  const acceptance = buildPageTtfbAcceptance()
  const byPath = new Map(acceptance.map((a) => [a.pagePath, a]))

  const report = byPath.get('/report')!
  assert.equal(report.verdict, '达标')
  assert.equal(report.avgTtfb, 0)
  assert.equal(report.evidence.length, 1)
  assert.equal(report.evidence[0].ttfb, 0)
  assert.equal(report.evidence[0].recordNo, 'TTFB-0006')

  const unmeasured = byPath.get('/unmeasured')!
  assert.equal(unmeasured.verdict, '待核')
  assert.equal(unmeasured.avgTtfb, null)
  assert.equal(unmeasured.evidence.length, 0)
})

test('发布复核-原结果: /unmeasured 维持待核，采用新证据标记为否', () => {
  resetReleaseReviews()
  const before = listReleaseReviews()
  assert.equal(before.length, 1)
  assert.equal(before[0].status, '待领取')
  assert.equal(before[0].batches.length, 2)

  const outcome = claimAndCheckout(1, 'keep-original')
  assert.equal(outcome.ok, true)
  const review = listReleaseReviews()[0]
  assert.equal(review.status, '已签出')
  assert.equal(review.adoptedNewEvidence, false)
  assert.equal(review.selectedBatchId, 'batch-1')

  const byPath = new Map(review.pageResults.map((r) => [r.pagePath, r]))
  const report = byPath.get('/report')!
  assert.equal(report.verdict, '达标')
  assert.equal(report.avgTtfb, 0)
  assert.deepEqual(report.evidenceRefs, ['TTFB-0006'])

  const unmeasured = byPath.get('/unmeasured')!
  assert.equal(unmeasured.verdict, '待核')
  assert.equal(unmeasured.avgTtfb, null)
  assert.equal(unmeasured.sampleCount, 0)
  assert.deepEqual(unmeasured.evidenceRefs, [])

  // 已签出不能重复领取
  const again = claimAndCheckout(1, 'adopt-new')
  assert.equal(again.ok, false)
})

test('发布复核-新证据: 采用补测零读数，/unmeasured 变为有确切来源的达标结论', () => {
  resetReleaseReviews()
  const outcome = claimAndCheckout(1, 'adopt-new')
  assert.equal(outcome.ok, true)
  const review = listReleaseReviews()[0]
  assert.equal(review.status, '已签出')
  assert.equal(review.adoptedNewEvidence, true)
  assert.equal(review.selectedBatchId, 'batch-2')

  const byPath = new Map(review.pageResults.map((r) => [r.pagePath, r]))
  const unmeasured = byPath.get('/unmeasured')!
  assert.equal(unmeasured.verdict, '达标')
  assert.equal(unmeasured.avgTtfb, 0)
  assert.equal(unmeasured.sampleCount, 1)
  assert.equal(unmeasured.usedNewEvidence, true)
  assert.deepEqual(unmeasured.evidenceRefs, ['TTFB-0008'])

  // 取用结果能说明采用了这笔新证据
  assert.match(review.conclusion, /已采用本批次新补齐的有效零读数/)
  const evidence = evidenceForSignedReview(review, 'TTFB-0008')
  assert.ok(evidence)
  assert.equal(evidence!.ttfb, 0)
  assert.equal(evidence!.pagePath, '/unmeasured')
})

test('签出后改业务页数据，旧意见证据快照不变（离线复查不二次访问）', () => {
  resetReleaseReviews()
  claimAndCheckout(1, 'adopt-new')
  const review = listReleaseReviews()[0]
  const snapshotBefore = JSON.stringify(review.pageResults)
  const evidenceBefore = JSON.stringify(
    review.batches.find((b) => b.batchId === review.selectedBatchId)!.evidence,
  )

  // 模拟业务页（首字节时间模块）后续发生变化/被撤回：复核快照不受影响
  resetModule('ttfb')

  const reviewAfter = listReleaseReviews()[0]
  assert.equal(JSON.stringify(reviewAfter.pageResults), snapshotBefore)
  const evidenceAfter = JSON.stringify(
    reviewAfter.batches.find((b) => b.batchId === reviewAfter.selectedBatchId)!.evidence,
  )
  assert.equal(evidenceAfter, evidenceBefore)

  // 旧意见里仍查得到以前缺的测量（/unmeasured 的 TTFB-0008）
  const ev = evidenceForSignedReview(reviewAfter, 'TTFB-0008')
  assert.ok(ev)
  assert.equal(ev!.requestUrl, '/unmeasured')
  assert.equal(ev!.ttfb, 0)
})

test('两页业务报告对不上时可分别按真实请求核对各自证据', () => {
  resetReleaseReviews()
  claimAndCheckout(1, 'keep-original')
  const review = listReleaseReviews()[0]
  const reportEvidence = evidenceForSignedReview(review, 'TTFB-0006')
  assert.equal(reportEvidence?.requestUrl, '/report')
  assert.equal(reportEvidence?.ttfb, 0)
  // /unmeasured 在原结果批次里没有证据 -> 查不到，符合待核
  assert.equal(evidenceForSignedReview(review, 'TTFB-0008'), undefined)

  // 切到新证据口径的另一份签出（重置后重新领取）
  resetReleaseReviews()
  claimAndCheckout(1, 'adopt-new')
  const reviewNew = listReleaseReviews()[0]
  assert.ok(evidenceForSignedReview(reviewNew, 'TTFB-0008'))
  assert.equal(evidenceForSignedReview(reviewNew, 'TTFB-0008')?.pagePath, '/unmeasured')
})
