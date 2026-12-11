import { getReview, allReviews, upsertReview, resetReviews } from '@/data/review-store'
import { judgeMeasuredTtfb } from '@/domain/ttfb'
import type {
  ReleaseReview,
  ReviewPageResult,
  ReadingBatch,
  TtfbEvidence,
  PageVerdict,
} from '@/domain/review'

export type ClaimMode = 'keep-original' | 'adopt-new'

export interface ActionOutcome {
  ok: boolean
  message: string
  review?: ReleaseReview
}

/**
 * 用某个读数批次的证据，逐页计算验收结论。
 * 规则：
 * - 真实测为 0 的样本照常入算并参与判定（0ms <= 阈值 => 达标）；
 * - 该批次里完全没有证据的页面保持「待核」，不会被折算成 0ms；
 * - 是否采用新补齐证据按批次标记逐页落实到结论上。
 */
export function evaluateBatch(batch: ReadingBatch, threshold: number): ReviewPageResult[] {
  const byPage = new Map<string, TtfbEvidence[]>()
  for (const evidence of batch.evidence) {
    const list = byPage.get(evidence.pagePath) ?? []
    list.push(evidence)
    byPage.set(evidence.pagePath, list)
  }
  return Array.from(byPage.entries())
    .map(([pagePath, evidenceList]) => {
      const values = evidenceList.map((item) => item.ttfb)
      const avg = Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
      const verdict: PageVerdict = judgeMeasuredTtfb(avg, threshold)
      return {
        pagePath,
        evidenceRefs: evidenceList.map((item) => item.recordNo),
        sampleCount: values.length,
        avgTtfb: avg,
        verdict,
        reason:
          verdict === '达标'
            ? `有效样本${values.length}条，均值${avg}ms（含真实0毫秒样本），不高于阈值${threshold}ms，判定达标`
            : `有效样本${values.length}条，均值${avg}ms，高于阈值${threshold}ms，判定未达标`,
        usedNewEvidence: batch.fillsPreviousGap,
      }
    })
    .sort((a, b) => a.pagePath.localeCompare(b.pagePath))
}

/** 复核单覆盖、但某批次完全缺证据的页面：按「待核」准备说明，不参与达标判定。 */
export function pendingPagesWithoutEvidence(
  review: ReleaseReview,
  batch: ReadingBatch,
): ReviewPageResult[] {
  const covered = new Set(batch.evidence.map((item) => item.pagePath))
  const allCovered = new Set<string>()
  for (const item of review.batches) {
    for (const evidence of item.evidence) allCovered.add(evidence.pagePath)
  }
  return Array.from(allCovered)
    .filter((pagePath) => !covered.has(pagePath))
    .sort((a, b) => a.localeCompare(b))
    .map((pagePath) => ({
      pagePath,
      evidenceRefs: [],
      sampleCount: 0,
      avgTtfb: null,
      verdict: '待核' as const,
      reason: '本批次没有该页面的任何首字节样本，沿用原派发口径保持待核，不折算为0ms',
      usedNewEvidence: false,
    }))
}

function buildConclusion(review: ReleaseReview, batch: ReadingBatch, mode: ClaimMode, results: ReviewPageResult[]): string {
  const lines: string[] = []
  lines.push(`【发布复核意见】${review.reviewNo}｜${review.title}`)
  lines.push(`发布版本：${review.releaseVersion}　阈值：TTFB <= ${review.threshold}ms`)
  lines.push(`领取批次：${batch.label}（来源：${batch.source}）`)
  if (mode === 'adopt-new') {
    lines.push('证据采用：已采用本批次新补齐的有效零读数作为本次结论的确切新来源。')
  } else {
    lines.push('证据采用：沿用原派发口径的读数结果，未采用后续补测的新证据。')
  }
  lines.push('逐页结论：')
  for (const result of results) {
    const value = result.avgTtfb === null ? '未测（无样本）' : `${result.avgTtfb}ms`
    const evidence = result.evidenceRefs.length ? result.evidenceRefs.join('、') : '无证据'
    lines.push(`- ${result.pagePath}：${result.verdict}｜TTFB=${value}｜样本${result.sampleCount}条｜证据[${evidence}]`)
  }
  const pending = results.filter((item) => item.verdict === '待核').map((item) => item.pagePath)
  lines.push(pending.length ? `待核页面：${pending.join('、')}（补齐测量后再复核）` : '待核页面：无')
  lines.push(`签出时间：${new Date().toISOString()}`)
  return lines.join('\n')
}

/**
 * 领取并签出一份待领取的复核单。
 * keep-original：按 /unmeasured 无证据时准备的原待核说明交付；
 * adopt-new：实际领取前采用同页面刚确认的有效零读数，出一份有确切新来源的结论。
 * 签出后固定证据快照与意见，之后业务页变化不影响这份意见。
 */
export function claimAndCheckout(reviewId: number, mode: ClaimMode): ActionOutcome {
  const review = getReview(reviewId)
  if (!review) {
    return { ok: false, message: `没有找到编号为 ${reviewId} 的发布复核单` }
  }
  if (review.status !== '待领取') {
    return { ok: false, message: `复核单 ${review.reviewNo} 已签出，不能重复领取` }
  }
  // adopt-new 必须存在补齐过缺测的批次；否则退回到原口径，避免凭空采用。
  let batch = review.batches.find((item) => item.batchId === review.selectedBatchId)
  if (mode === 'adopt-new') {
    batch = review.batches.find((item) => item.fillsPreviousGap)
    if (!batch) {
      return { ok: false, message: '没有可采用的新补齐证据，无法按新来源出结论' }
    }
  }
  if (!batch) {
    // 默认领取第一批（原派发口径）。
    batch = review.batches[0]
  }
  if (!batch) {
    return { ok: false, message: '复核单没有任何读数批次，无法领取' }
  }

  const measured = evaluateBatch(batch, review.threshold)
  const pending = pendingPagesWithoutEvidence(review, batch)
  const pageResults = [...measured, ...pending].sort((a, b) => a.pagePath.localeCompare(b.pagePath))
  const adoptedNewEvidence = mode === 'adopt-new' && batch.fillsPreviousGap
  const now = new Date().toISOString()
  const conclusion = buildConclusion(review, batch, mode, pageResults)

  const next: ReleaseReview = {
    ...review,
    status: '已签出',
    selectedBatchId: batch.batchId,
    adoptedNewEvidence,
    // 深拷贝快照：签出后证据与结论脱离业务页当前数据，复查时只读这份快照。
    pageResults: JSON.parse(JSON.stringify(pageResults)) as ReviewPageResult[],
    conclusion,
    claimedAt: now,
    checkedOutAt: now,
    events: [
      ...review.events,
      {
        at: now,
        action: mode === 'adopt-new' ? '领取并签出（采用新补齐证据）' : '领取并签出（沿用原结果）',
        detail:
          mode === 'adopt-new'
            ? `采用「${batch.label}」的有效零读数，新证据来源：${batch.source}`
            : `按原派发口径交付，使用「${batch.label}」，/unmeasured 维持待核说明`,
      },
    ],
  }
  upsertReview(next)
  return {
    ok: true,
    message:
      mode === 'adopt-new'
        ? `复核单 ${review.reviewNo} 已采用新补齐证据签出`
        : `复核单 ${review.reviewNo} 已按原结果签出，待核说明保持不变`,
    review: next,
  }
}

export function listReleaseReviews(): ReleaseReview[] {
  return allReviews().sort((a, b) => b.id - a.id)
}

export function resetReleaseReviews(): ReleaseReview[] {
  return resetReviews()
}

/** 签出意见复查时，按证据登记编号回看该意见当时固定的证据明细（全部来自快照，不重新访问业务页）。 */
export function evidenceForSignedReview(review: ReleaseReview, recordNo: string): TtfbEvidence | undefined {
  if (review.status !== '已签出' || !review.selectedBatchId) return undefined
  const batch = review.batches.find((item) => item.batchId === review.selectedBatchId)
  return batch?.evidence.find((item) => item.recordNo === recordNo)
}
