<template>
  <section class="page" data-module="review">
    <header class="page-head">
      <div>
        <h2>发布复核</h2>
        <p class="page-desc">
          首字节验收的领取与签出。读数批次、证据快照与已出具意见全部保存在本机，
          从原入口重开或断开业务页网络后，复核旧意见不需要第二次访问原业务页面。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn" type="button" @click="refresh">刷新列表</button>
        <button class="btn ghost" type="button" @click="resetAll">重置复核示例</button>
      </div>
    </header>

    <div class="stat-row">
      <article class="stat-card">
        <span class="stat-label">复核单总数</span>
        <strong class="stat-value">{{ reviews.length }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">待领取</span>
        <strong class="stat-value" data-testid="pending-review-count">{{ pendingCount }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">已签出</span>
        <strong class="stat-value" data-testid="checkedout-review-count">{{ checkedOutCount }}</strong>
      </article>
    </div>

    <article
      v-for="review in reviews"
      :key="review.id"
      class="review-card"
      :data-testid="`review-card-${review.id}`"
      :data-status="review.status"
    >
      <header class="review-head">
        <div>
          <h3 style="margin:0;">{{ review.title }}</h3>
          <p class="page-desc" style="margin:4px 0 0;">
            {{ review.reviewNo }} ｜ 版本 {{ review.releaseVersion }} ｜ 阈值 TTFB &lt;= {{ review.threshold }}ms
          </p>
        </div>
        <span :class="review.status === '已签出' ? 'pass-tag' : 'warn-tag'" data-testid="review-status">
          {{ review.status }}
        </span>
      </header>

      <h4 class="review-sub">读数批次（不同来源的实际读数）</h4>
      <table class="data-table">
        <thead>
          <tr>
            <th>批次</th>
            <th>来源</th>
            <th>采集时刻</th>
            <th>样本数</th>
            <th>覆盖页面</th>
            <th>证据登记编号（真实请求）</th>
            <th>新补齐证据</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="batch in review.batches"
            :key="batch.batchId"
            :data-testid="`batch-row-${review.id}-${batch.batchId}`"
            :data-selected="review.selectedBatchId === batch.batchId"
          >
            <td>{{ batch.label }}</td>
            <td>{{ batch.source }}</td>
            <td>{{ formatTime(batch.collectedAt) }}</td>
            <td :data-testid="`batch-count-${batch.batchId}`">{{ batch.evidence.length }}</td>
            <td>{{ batchPages(batch).join('、') || '—' }}</td>
            <td style="max-width:260px;">
              <span v-if="batch.evidence.length" class="evidence-list" style="padding:0;list-style:none;">
                <span v-for="ev in batch.evidence" :key="ev.recordNo" class="batch-ev-chip" :data-testid="`batch-ev-${batch.batchId}-${ev.recordNo}`">
                  {{ ev.recordNo }}（{{ ev.pagePath }} · {{ ev.ttfb }}ms）
                </span>
              </span>
              <span v-else class="unmeasured-tag">无证据</span>
            </td>
            <td :data-testid="`batch-gap-${batch.batchId}`">
              <span v-if="batch.fillsPreviousGap" class="pass-tag">是，补齐缺测页面</span>
              <span v-else class="unmeasured-tag">否</span>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- 待领取：发布人按领到的口径二选一 -->
      <div v-if="review.status === '待领取'" class="claim-box" :data-testid="`claim-box-${review.id}`">
        <p class="page-desc" style="margin:0 0 8px;">
          复核单尚未领取。可沿用 /unmeasured 无证据时准备的原待核说明交付；
          也可在实际领取前采用同页面刚刚确认的有效零读数，出一份有确切新来源的结论。
        </p>
        <div class="page-actions">
          <button
            class="btn"
            type="button"
            :data-testid="`claim-original-${review.id}`"
            @click="claim(review.id, 'keep-original')"
          >
            按原结果领取（/unmeasured 维持待核）
          </button>
          <button
            class="btn primary"
            type="button"
            :data-testid="`claim-new-${review.id}`"
            @click="claim(review.id, 'adopt-new')"
          >
            采用有效零读数领取（含新来源结论）
          </button>
        </div>
      </div>

      <!-- 已签出：意见与证据快照固定，可离线复查 -->
      <div v-else class="checked-box" :data-testid="`checked-box-${review.id}`">
        <h4 class="review-sub">已出具意见（签出后不可变）</h4>
        <p class="page-desc" style="margin:0 0 6px;">
          领取批次：{{ selectedBatchLabel(review) }} ｜
          是否采用新补齐证据：
          <strong :data-testid="`adopted-flag-${review.id}`">{{ review.adoptedNewEvidence ? '是' : '否' }}</strong>
          ｜ 签出时刻：{{ formatTime(review.checkedOutAt) }}
        </p>
        <pre class="conclusion-box" :data-testid="`conclusion-${review.id}`">{{ review.conclusion }}</pre>

        <h4 class="review-sub">逐页结论与当时所用证据</h4>
        <table class="data-table">
          <thead>
            <tr>
              <th>页面路径</th>
              <th>结论</th>
              <th>TTFB均值</th>
              <th>样本数</th>
              <th>采用新证据</th>
              <th>判定依据</th>
              <th>证据登记编号（可回看）</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="result in review.pageResults"
              :key="result.pagePath"
              :data-testid="`result-row-${review.id}-${result.pagePath}`"
            >
              <td>{{ result.pagePath }}</td>
              <td :data-testid="`result-verdict-${review.id}-${result.pagePath}`">
                <span :class="verdictClass(result.verdict)">{{ result.verdict }}</span>
              </td>
              <td :data-testid="`result-avg-${review.id}-${result.pagePath}`">
                <span v-if="result.avgTtfb === null" class="unmeasured-tag">未测（无样本）</span>
                <span v-else>{{ result.avgTtfb }}ms</span>
              </td>
              <td :data-testid="`result-samples-${review.id}-${result.pagePath}`">{{ result.sampleCount }}</td>
              <td>{{ result.usedNewEvidence ? '是' : '否' }}</td>
              <td style="max-width:300px;">{{ result.reason }}</td>
              <td>
                <template v-if="result.evidenceRefs.length">
                  <button
                    v-for="refNo in result.evidenceRefs"
                    :key="refNo"
                    class="link"
                    type="button"
                    :data-testid="`evidence-link-${review.id}-${refNo}`"
                    @click="openEvidence(review, refNo)"
                  >
                    {{ refNo }}
                  </button>
                </template>
                <span v-else class="unmeasured-tag">无证据，待核</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <h4 class="review-sub">流转留痕</h4>
      <ul class="event-list" :data-testid="`events-${review.id}`">
        <li v-for="(event, index) in review.events" :key="index">
          {{ formatTime(event.at) }} ｜ {{ event.action }} ｜ {{ event.detail }}
        </li>
      </ul>
    </article>

    <p v-if="!reviews.length" class="empty-state">暂无发布复核单</p>

    <div v-if="activeEvidence" class="modal-backdrop" data-testid="evidence-modal" @click.self="activeEvidence = null">
      <div class="modal">
        <h3>证据快照：{{ activeEvidence.recordNo }}</h3>
        <dl class="evidence-detail">
          <dt>请求URL（真实请求）</dt><dd>{{ activeEvidence.requestUrl }}</dd>
          <dt>业务页面</dt><dd>{{ activeEvidence.pagePath }}</dd>
          <dt>TTFB毫秒</dt><dd data-testid="evidence-ttfb">{{ activeEvidence.ttfb }}ms（真实读数，0 也是实测）</dd>
          <dt>服务响应</dt><dd>{{ activeEvidence.serviceResponse }}</dd>
          <dt>来源批次</dt><dd>{{ activeEvidence.note }}</dd>
          <dt>负责人 / 版本</dt><dd>{{ activeEvidence.owner }} / {{ activeEvidence.version }}</dd>
        </dl>
        <p class="page-desc">该证据在签出时已固定为快照，复查只读本地数据，无需再次访问原业务页面。</p>
        <div class="page-actions">
          <button class="btn primary" type="button" @click="activeEvidence = null">关闭</button>
        </div>
      </div>
    </div>

    <p v-if="message" class="error-text" data-testid="review-message">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  claimAndCheckout,
  evidenceForSignedReview,
  listReleaseReviews,
  resetReleaseReviews,
  type ClaimMode,
} from '@/api/review-service'
import type { ReadingBatch, ReleaseReview, TtfbEvidence } from '@/domain/review'

const reviews = ref<ReleaseReview[]>([])
const message = ref('')
const activeEvidence = ref<TtfbEvidence | null>(null)

const pendingCount = computed(() => reviews.value.filter((item) => item.status === '待领取').length)
const checkedOutCount = computed(() => reviews.value.filter((item) => item.status === '已签出').length)

function refresh() {
  reviews.value = listReleaseReviews()
}

function claim(id: number, mode: ClaimMode) {
  message.value = ''
  const outcome = claimAndCheckout(id, mode)
  message.value = outcome.message
  if (outcome.ok) refresh()
}

function resetAll() {
  if (confirm('确定要重置发布复核示例数据吗？当前签出意见将丢失。')) {
    resetReleaseReviews()
    refresh()
  }
}

function batchPages(batch: ReadingBatch): string[] {
  return Array.from(new Set(batch.evidence.map((item) => item.pagePath))).sort()
}

function selectedBatchLabel(review: ReleaseReview): string {
  const batch = review.batches.find((item) => item.batchId === review.selectedBatchId)
  return batch ? batch.label : '—'
}

function openEvidence(review: ReleaseReview, recordNo: string) {
  activeEvidence.value = evidenceForSignedReview(review, recordNo) ?? null
}

function verdictClass(verdict: string): string {
  if (verdict === '达标') return 'pass-tag'
  if (verdict === '未达标') return 'fail-tag'
  return 'warn-tag'
}

function formatTime(value: string | null): string {
  if (!value) return '—'
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? value : new Date(parsed).toLocaleString('zh-CN', { hour12: false })
}

onMounted(refresh)
</script>

<style scoped>
.review-card {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 16px;
  margin-bottom: 18px;
}
.review-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}
.review-sub {
  margin: 16px 0 8px;
  font-size: 14px;
}
.claim-box,
.checked-box {
  margin-top: 12px;
  padding: 12px 14px;
  border: 1px dashed var(--border);
  border-radius: 8px;
  background: #fafbfc;
}
.conclusion-box {
  white-space: pre-wrap;
  background: #101828;
  color: #e5e7eb;
  border-radius: 8px;
  padding: 12px 14px;
  font-size: 12px;
  line-height: 1.7;
  margin: 0 0 8px;
}
.event-list {
  margin: 6px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--muted);
}
.event-list li { margin-bottom: 4px; }
.evidence-detail {
  display: grid;
  grid-template-columns: 140px 1fr;
  gap: 6px 12px;
  margin: 8px 0;
  font-size: 13px;
}
.evidence-detail dt { color: var(--muted); }
.evidence-detail dd { margin: 0; }
.unmeasured-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f1f5f9;
  color: var(--muted);
  font-size: 12px;
}
.batch-ev-chip {
  display: inline-block;
  margin: 2px 4px 2px 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: #eef2f7;
  font-size: 11px;
  color: #334155;
  white-space: nowrap;
}
</style>
