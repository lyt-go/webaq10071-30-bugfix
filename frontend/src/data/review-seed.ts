import type { ReleaseReview } from '@/domain/review'

// 发布复核示例：一份还没领取的复核单，挂着两份不同来源的实际读数。
// - 第一批（现场首字节读数）：/report 有真实测为 0 毫秒的有效样本；/unmeasured 缺样本，按待核准备说明。
// - 第二批（发布前补测）：确实补齐了 /unmeasured 的有效零读数，fillsPreviousGap=true。
// 领取前发布人可以选择任一批次：沿用旧待核说明，或采用刚确认的有效零读数出一份有确切新来源的结论。
export const SEED_REVIEWS: ReleaseReview[] = [
  {
    id: 1,
    reviewNo: 'REV-2026-0001',
    title: 'v2.4.1 首字节验收发布复核',
    releaseVersion: 'v2.4.1',
    threshold: 800,
    status: '待领取',
    createdAt: '2026-12-10T09:00:00.000Z',
    batches: [
      {
        batchId: 'batch-1',
        label: '现场首字节读数·第一批',
        source: '现场采集（原派发口径）',
        collectedAt: '2026-12-10T09:05:00.000Z',
        fillsPreviousGap: false,
        evidence: [
          {
            recordNo: 'TTFB-0006',
            requestUrl: '/report',
            pagePath: '/report',
            ttfb: 0,
            serviceResponse: '200',
            owner: '王鹏',
            version: 'v2.4.1',
            note: '缓存命中，真实TTFB为0毫秒（有效样本，参与判定）',
          },
          // 第一批里 /unmeasured 没有任何证据，对应「待核」说明。
        ],
      },
      {
        batchId: 'batch-2',
        label: '发布前补测·第二批',
        source: '发布前补测（同页面刚刚确认的有效零读数）',
        collectedAt: '2026-12-10T10:30:00.000Z',
        fillsPreviousGap: true,
        evidence: [
          {
            recordNo: 'TTFB-0007',
            requestUrl: '/report',
            pagePath: '/report',
            ttfb: 0,
            serviceResponse: '200',
            owner: '王鹏',
            version: 'v2.4.1',
            note: '补测复核：/report 仍为真实0毫秒',
          },
          {
            recordNo: 'TTFB-0008',
            requestUrl: '/unmeasured',
            pagePath: '/unmeasured',
            ttfb: 0,
            serviceResponse: '200',
            owner: '李敏',
            version: 'v2.4.1',
            note: '新补齐证据：/unmeasured 首次测到，真实TTFB为0毫秒',
          },
        ],
      },
    ],
    selectedBatchId: null,
    adoptedNewEvidence: false,
    pageResults: [],
    conclusion: '',
    claimedAt: null,
    checkedOutAt: null,
    events: [
      {
        at: '2026-12-10T09:00:00.000Z',
        action: '创建复核单',
        detail: '按原派发口径创建，首批读数中 /unmeasured 缺首字节样本，准备待核说明',
      },
      {
        at: '2026-12-10T10:30:00.000Z',
        action: '补测读数到达',
        detail: '第二批读数补齐 /unmeasured 的有效零读数（新证据，领取时可决定是否采用）',
      },
    ],
  },
]
