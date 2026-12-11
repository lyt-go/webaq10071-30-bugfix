import type { EntryRow } from '@/data/types'

export const MODULE = 'ttfb'
export const ENTITY = '首字节时间'
export const NAME = '首字节时间'
export const OPERATION_TERM = "确认首字节"
export const FIELDS = ["请求URL", "TTFB毫秒", "服务响应", "登记编号", "负责人", "生效版本", "附注"]
export const REQUIRED_FIELDS = ["请求URL", "TTFB毫秒", "服务响应"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认首字节": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

// 首字节验收默认阈值（毫秒）：真实读数 <= 阈值即达标。
export const DEFAULT_TTFB_THRESHOLD = 800

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const field of REQUIRED_FIELDS) {
    if (!values[field]?.trim()) errors.push(field)
  }
  const url = values['请求URL']?.trim()
  if (url && !url.startsWith('/') && !url.startsWith('http')) {
    errors.push('请求URL需以/或http开头')
  }
  const ttfbStr = values['TTFB毫秒']?.trim()
  if (ttfbStr && (isNaN(Number(ttfbStr)) || Number(ttfbStr) < 0)) {
    errors.push('TTFB毫秒必须为非负整数')
  }
  const response = values['服务响应']?.trim()
  if (response && !/^\d{3}$/.test(response)) {
    errors.push('服务响应应为3位HTTP状态码')
  }
  return errors
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}

/**
 * 一条首字节读数里真实记录下来的毫秒数。
 * 只有字段存在、可解析且非负才算「测到了」；真实测到的 0 也是有效样本。
 * 空字符串、缺字段或无法解析都视为「未测」，返回 null，绝不折算成 0。
 */
export function readMeasuredTtfb(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (text === '') return null
  const n = Number(text)
  if (Number.isNaN(n) || n < 0) return null
  return n
}

/** 该条首字节记录是否留下了真实测量样本（测量为 0 也算）。 */
export function hasMeasuredTtfb(row: EntryRow): boolean {
  return readMeasuredTtfb(row['TTFB毫秒']) !== null
}

/** 把请求 URL 归一到业务页面路径，便于和加载序列里的「页面路径」对齐。 */
export function pagePathOfUrl(url: unknown): string {
  const text = String(url ?? '').trim()
  if (!text) return '未知'
  const noOrigin = text.startsWith('http')
    ? text.replace(/^https?:\/\/[^/]+/, '')
    : text
  const head = noOrigin.split('?')[0].split('#')[0].split('/').filter(Boolean)[0]
  return head ? `/${head}` : '未知'
}

/** 可参与统计/判定的有效首字节样本（真实测到 0 的样本同样入选）。 */
export function measuredSamples(rows: EntryRow[]): { row: EntryRow; ttfb: number; pagePath: string }[] {
  const samples: { row: EntryRow; ttfb: number; pagePath: string }[] = []
  for (const row of rows) {
    const ttfb = readMeasuredTtfb(row['TTFB毫秒'])
    if (ttfb === null) continue
    samples.push({ row, ttfb, pagePath: pagePathOfUrl(row['请求URL']) })
  }
  return samples
}

export interface TtfbStats {
  totalRequests: number
  measuredRequests: number
  unmeasuredRequests: number
  avgTtfb: number | null
  medianTtfb: number | null
  p95Ttfb: number | null
  fastRequests: number
  slowRequests: number
  errorRequests: number
}

export function calculateStats(rows: EntryRow[]): TtfbStats {
  // 仅统计真正测到的样本；未测记录不参与任何数值计算，避免把「缺样本」算成 0ms。
  const ttfbValues = measuredSamples(rows)
    .map((sample) => sample.ttfb)
    .sort((a, b) => a - b)

  const p95Index = Math.ceil(ttfbValues.length * 0.95) - 1
  const errors = rows.filter((row) => {
    const resp = String(row['服务响应'] ?? '')
    const code = Number(resp)
    return code >= 400
  }).length

  return {
    totalRequests: rows.length,
    measuredRequests: ttfbValues.length,
    unmeasuredRequests: rows.length - ttfbValues.length,
    avgTtfb: ttfbValues.length > 0 ? Math.round(ttfbValues.reduce((s, v) => s + v, 0) / ttfbValues.length) : null,
    medianTtfb: ttfbValues.length > 0 ? ttfbValues[Math.floor(ttfbValues.length / 2)] : null,
    p95Ttfb: ttfbValues.length > 0 ? ttfbValues[Math.max(0, p95Index)] : null,
    // 真实测为 0 的样本满足 <200，仍计入快速请求。
    fastRequests: ttfbValues.filter((t) => t < 200).length,
    slowRequests: ttfbValues.filter((t) => t > 1000).length,
    errorRequests: errors,
  }
}

export interface PageTtfbAcceptance {
  pagePath: string
  sampleCount: number
  measured: boolean
  avgTtfb: number | null
  verdict: '达标' | '未达标' | '待核'
  reason: string
}

/**
 * 按页面聚合首字节样本并做阈值判定：
 * - 有真实样本（含真实 0ms）：参与判定，0ms 达标；
 * - 一个样本都没有：保持「待核」，不给出 0ms 结论。
 */
export function evaluatePageTtfb(
  rows: EntryRow[],
  threshold: number = DEFAULT_TTFB_THRESHOLD,
): PageTtfbAcceptance[] {
  const map = new Map<string, number[]>()
  for (const sample of measuredSamples(rows)) {
    const list = map.get(sample.pagePath) ?? []
    list.push(sample.ttfb)
    map.set(sample.pagePath, list)
  }
  return Array.from(map.entries())
    .map(([pagePath, values]) => {
      const avg = Math.round(values.reduce((s, v) => s + v, 0) / values.length)
      const passed = avg <= threshold
      return {
        pagePath,
        sampleCount: values.length,
        measured: true,
        avgTtfb: avg,
        verdict: passed ? '达标' as const : '未达标' as const,
        reason: passed
          ? `有效样本${values.length}条，均值${avg}ms，阈值${threshold}ms，真实测量为0的样本同样参与判定`
          : `有效样本${values.length}条，均值${avg}ms，超过阈值${threshold}ms`,
      }
    })
    .sort((a, b) => a.pagePath.localeCompare(b.pagePath))
}

/** 单条读数的阈值判定；未测读数没有资格给结论，交给调用方按「待核」处理。 */
export function judgeMeasuredTtfb(
  ttfb: number,
  threshold: number = DEFAULT_TTFB_THRESHOLD,
): '达标' | '未达标' {
  return ttfb <= threshold ? '达标' : '未达标'
}

export function getUrlDistribution(rows: EntryRow[]): { url: string; count: number; avgTtfb: number | null; measuredCount: number; errorRate: number }[] {
  const map = new Map<string, { count: number; measured: number; totalTtfb: number; errors: number }>()
  for (const row of rows) {
    const url = String(row['请求URL'] ?? '未知')
    const ttfb = readMeasuredTtfb(row['TTFB毫秒'])
    const resp = Number(row['服务响应']) || 0
    const existing = map.get(url) ?? { count: 0, measured: 0, totalTtfb: 0, errors: 0 }
    existing.count++
    if (ttfb !== null) {
      existing.measured++
      existing.totalTtfb += ttfb
    }
    if (resp >= 400) existing.errors++
    map.set(url, existing)
  }
  return Array.from(map.entries())
    .map(([url, data]) => ({
      url,
      count: data.count,
      measuredCount: data.measured,
      avgTtfb: data.measured > 0 ? Math.round(data.totalTtfb / data.measured) : null,
      errorRate: data.count > 0 ? Math.round((data.errors / data.count) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)
}

export function classifyTtfb(ttfb: number): 'excellent' | 'good' | 'poor' {
  if (ttfb < 200) return 'excellent'
  if (ttfb < 800) return 'good'
  return 'poor'
}
