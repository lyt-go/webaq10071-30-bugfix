/**
 * 发布复核领域模型。
 *
 * 设计要点：
 * - 复核单有自己独立的本地存储，读数批次、证据快照、领取/签出留痕全部落盘；
 * - 一份复核单在「待领取」阶段可以挂多份不同来源的实际读数（批次）；
 * - 领取时固定一个批次作为本次结论的证据来源，签出后意见与证据快照不可变，
 *   之后即使业务页（首字节时间模块）再变化，旧意见仍按当时事实复查；
 * - 真实测为 0 的样本有资格参与判定；没有任何样本的页面保持「待核」。
 */

export const REVIEW_STORAGE_KEY = 'load-timeline:release-reviews'

/** 一条真实请求的首字节读数证据。ttfb 为 0 表示真实测到 0 毫秒，仍属有效样本。 */
export interface TtfbEvidence {
  /** 来源登记编号，对应首字节时间模块的记录，便于回到真实请求核对 */
  recordNo: string
  requestUrl: string
  pagePath: string
  ttfb: number
  serviceResponse: string
  owner: string
  version: string
  note: string
}

/** 一次现场/补测得到的读数批次。 */
export interface ReadingBatch {
  batchId: string
  label: string
  source: string
  collectedAt: string
  /** 该批次新补齐了此前缺测页面的证据时为 true（取用结果要能说明是否采用这笔新证据） */
  fillsPreviousGap: boolean
  evidence: TtfbEvidence[]
}

export type PageVerdict = '达标' | '未达标' | '待核'

export interface ReviewPageResult {
  pagePath: string
  /** 本次结论实际使用的证据；待核页面为空数组 */
  evidenceRefs: string[]
  sampleCount: number
  avgTtfb: number | null
  verdict: PageVerdict
  reason: string
  /** 是否采用了本批次新补齐的证据 */
  usedNewEvidence: boolean
}

export interface ReviewEvent {
  at: string
  action: string
  detail: string
}

/** 发布复核单。 */
export interface ReleaseReview {
  id: number
  reviewNo: string
  title: string
  releaseVersion: string
  threshold: number
  status: '待领取' | '已签出'
  createdAt: string
  /** 待领取阶段可见的全部读数批次（不同来源的实际读数） */
  batches: ReadingBatch[]
  /** 领取时选定的批次；未领取为 null */
  selectedBatchId: string | null
  /** 领取时是否采用了新补齐证据 */
  adoptedNewEvidence: boolean
  /** 签出时固定的逐页结论与证据快照 */
  pageResults: ReviewPageResult[]
  /** 签出意见全文，交付给发布人 */
  conclusion: string
  claimedAt: string | null
  checkedOutAt: string | null
  events: ReviewEvent[]
}

export interface ReviewStoreState {
  reviews: ReleaseReview[]
}
