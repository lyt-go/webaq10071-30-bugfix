<template>
  <section class="page">
    <header class="page-head">
      <div>
        <h2>运营概览</h2>
        <p class="page-desc">汇总各业务模块的关键指标，先看总量再看异常。</p>
      </div>
      <div class="page-actions">
        <button class="btn" type="button" @click="refresh">重新统计</button>
        <button class="btn primary" type="button" @click="downloadJson">导出JSON</button>
        <button class="btn" type="button" @click="downloadCsv">导出CSV</button>
      </div>
    </header>
    <div class="stat-row">
      <article v-for="card in cards" :key="card.label" class="stat-card">
        <span class="stat-label">{{ card.label }}</span>
        <strong class="stat-value">{{ card.value }}</strong>
      </article>
    </div>
    <table class="data-table">
      <thead>
        <tr><th>业务模块</th><th>记录总数</th><th>待处理</th><th>异常量</th><th>健康度</th></tr>
      </thead>
      <tbody>
        <tr v-for="row in moduleRows" :key="row.name">
          <td>{{ row.name }}</td>
          <td>{{ row.created }}</td>
          <td>{{ row.pending }}</td>
          <td>{{ row.abnormal }}</td>
          <td>
            <span :class="healthClass(row)">{{ healthLabel(row) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <h3 style="margin-top:24px;">跨模块页面聚合</h3>
    <table class="data-table" v-if="pageAggregations.length > 0">
      <thead>
        <tr>
          <th>页面路径</th>
          <th>加载序列</th>
          <th>TTFB样本数</th>
          <th>TTFB均值</th>
          <th>首字节验收</th>
          <th>FCP均值</th>
          <th>LCP均值</th>
          <th>TTI均值</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="agg in pageAggregations" :key="agg.pagePath" :data-testid="`agg-row-${agg.pagePath}`">
          <td>{{ agg.pagePath }}</td>
          <td>{{ agg.timelineCount }}</td>
          <td :data-testid="`ttfb-sample-count-${agg.pagePath}`">{{ agg.ttfbSampleCount }}</td>
          <td :data-testid="`ttfb-avg-${agg.pagePath}`">
            <span v-if="agg.ttfbAvg === null" class="unmeasured-tag" :data-measured="false">未测（无样本）</span>
            <span v-else :data-measured="true">{{ agg.ttfbAvg }}ms</span>
          </td>
          <td :data-testid="`ttfb-verdict-${agg.pagePath}`">
            <span :class="verdictClass(agg.ttfbVerdict)">{{ agg.ttfbVerdict }}</span>
          </td>
          <td>{{ agg.fcpAvg }}ms</td>
          <td>{{ agg.lcpAvg }}ms</td>
          <td>{{ agg.ttiAvg }}ms</td>
        </tr>
      </tbody>
    </table>

    <h3 style="margin-top:24px;">首字节验收证据（发布复核口径）</h3>
    <p class="page-desc">
      只统计真实测到的首字节样本：真实测为 0 毫秒按 0ms 入算并照常参与达标判定；完全缺样本的页面保持「待核」，不会显示成 0ms。
    </p>
    <table class="data-table">
      <thead>
        <tr>
          <th>页面路径</th>
          <th>有效样本</th>
          <th>TTFB均值</th>
          <th>验收结论</th>
          <th>判定依据</th>
          <th>证据明细</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in ttfbAcceptance" :key="item.pagePath" :data-testid="`accept-row-${item.pagePath}`">
          <td>{{ item.pagePath }}</td>
          <td :data-testid="`accept-sample-count-${item.pagePath}`">{{ item.sampleCount }}</td>
          <td :data-testid="`accept-avg-${item.pagePath}`">
            <span v-if="item.avgTtfb === null" class="unmeasured-tag">未测</span>
            <span v-else>{{ item.avgTtfb }}ms</span>
          </td>
          <td :data-testid="`accept-verdict-${item.pagePath}`">
            <span :class="verdictClass(item.verdict)">{{ item.verdict }}</span>
          </td>
          <td style="max-width:320px;">{{ item.reason }}</td>
          <td style="max-width:360px;">
            <ul v-if="item.evidence.length" class="evidence-list" :data-testid="`accept-evidence-${item.pagePath}`">
              <li v-for="(ev, idx) in item.evidence" :key="idx">
                {{ ev.requestUrl }} · {{ ev.ttfb }}ms · {{ ev.serviceResponse }} · {{ ev.batchLabel }} · {{ ev.recordNo }}
              </li>
            </ul>
            <span v-else class="unmeasured-tag" :data-testid="`accept-no-evidence-${item.pagePath}`">无证据，待补测</span>
          </td>
        </tr>
        <tr v-if="!ttfbAcceptance.length">
          <td colspan="6" class="empty-state">暂无可核对的首字节页面</td>
        </tr>
      </tbody>
    </table>
    <footer class="page-foot">
      <span>数据保存在本机浏览器里，换浏览器或清缓存会回到示例数据</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

import {
  loadOverview,
  aggregateByPagePath,
  buildPageTtfbAcceptance,
  type PageLoadAggregation,
  type PageTtfbAcceptanceView,
  downloadAllJson,
  downloadCrossModuleCsv,
} from '@/api/local-service'
import type { OverviewResult } from '@/data/types'

const cards = ref<OverviewResult['cards']>([])
const moduleRows = ref<OverviewResult['modules']>([])
const pageAggregations = ref<PageLoadAggregation[]>([])
const ttfbAcceptance = ref<PageTtfbAcceptanceView[]>([])

function refresh() {
  const payload = loadOverview()
  cards.value = payload.cards
  moduleRows.value = payload.modules
  try {
    pageAggregations.value = aggregateByPagePath()
    ttfbAcceptance.value = buildPageTtfbAcceptance()
  } catch {
    pageAggregations.value = []
    ttfbAcceptance.value = []
  }
}

function verdictClass(verdict: string): string {
  if (verdict === '达标') return 'pass-tag'
  if (verdict === '未达标') return 'fail-tag'
  return 'warn-tag'
}

function healthClass(row: { pending: number; abnormal: number }): string {
  if (row.abnormal > 0) return 'fail-tag'
  if (row.pending > 2) return 'warn-tag'
  return 'pass-tag'
}

function healthLabel(row: { pending: number; abnormal: number }): string {
  if (row.abnormal > 0) return '异常'
  if (row.pending > 2) return '待处理'
  return '正常'
}

function downloadJson() {
  try { downloadAllJson() } catch { /* noop */ }
}

function downloadCsv() {
  try { downloadCrossModuleCsv() } catch { /* noop */ }
}

onMounted(refresh)
</script>