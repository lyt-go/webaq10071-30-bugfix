// verify/review.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";

// frontend/src/domain/ttfb.ts
var DEFAULT_TTFB_THRESHOLD = 800;
function readMeasuredTtfb(value) {
  if (value === null || value === void 0) return null;
  const text = String(value).trim();
  if (text === "") return null;
  const n = Number(text);
  if (Number.isNaN(n) || n < 0) return null;
  return n;
}
function hasMeasuredTtfb(row2) {
  return readMeasuredTtfb(row2["TTFB\u6BEB\u79D2"]) !== null;
}
function pagePathOfUrl(url) {
  const text = String(url ?? "").trim();
  if (!text) return "\u672A\u77E5";
  const noOrigin = text.startsWith("http") ? text.replace(/^https?:\/\/[^/]+/, "") : text;
  const head = noOrigin.split("?")[0].split("#")[0].split("/").filter(Boolean)[0];
  return head ? `/${head}` : "\u672A\u77E5";
}
function measuredSamples(rows) {
  const samples = [];
  for (const row2 of rows) {
    const ttfb = readMeasuredTtfb(row2["TTFB\u6BEB\u79D2"]);
    if (ttfb === null) continue;
    samples.push({ row: row2, ttfb, pagePath: pagePathOfUrl(row2["\u8BF7\u6C42URL"]) });
  }
  return samples;
}
function calculateStats(rows) {
  const ttfbValues = measuredSamples(rows).map((sample) => sample.ttfb).sort((a, b) => a - b);
  const p95Index = Math.ceil(ttfbValues.length * 0.95) - 1;
  const errors = rows.filter((row2) => {
    const resp = String(row2["\u670D\u52A1\u54CD\u5E94"] ?? "");
    const code = Number(resp);
    return code >= 400;
  }).length;
  return {
    totalRequests: rows.length,
    measuredRequests: ttfbValues.length,
    unmeasuredRequests: rows.length - ttfbValues.length,
    avgTtfb: ttfbValues.length > 0 ? Math.round(ttfbValues.reduce((s, v) => s + v, 0) / ttfbValues.length) : null,
    medianTtfb: ttfbValues.length > 0 ? ttfbValues[Math.floor(ttfbValues.length / 2)] : null,
    p95Ttfb: ttfbValues.length > 0 ? ttfbValues[Math.max(0, p95Index)] : null,
    // 真实测为 0 的样本满足 <200，仍计入快速请求。
    fastRequests: ttfbValues.filter((t) => t < 200).length,
    slowRequests: ttfbValues.filter((t) => t > 1e3).length,
    errorRequests: errors
  };
}
function evaluatePageTtfb(rows, threshold = DEFAULT_TTFB_THRESHOLD) {
  const map = /* @__PURE__ */ new Map();
  for (const sample of measuredSamples(rows)) {
    const list = map.get(sample.pagePath) ?? [];
    list.push(sample.ttfb);
    map.set(sample.pagePath, list);
  }
  return Array.from(map.entries()).map(([pagePath, values]) => {
    const avg = Math.round(values.reduce((s, v) => s + v, 0) / values.length);
    const passed = avg <= threshold;
    return {
      pagePath,
      sampleCount: values.length,
      measured: true,
      avgTtfb: avg,
      verdict: passed ? "\u8FBE\u6807" : "\u672A\u8FBE\u6807",
      reason: passed ? `\u6709\u6548\u6837\u672C${values.length}\u6761\uFF0C\u5747\u503C${avg}ms\uFF0C\u9608\u503C${threshold}ms\uFF0C\u771F\u5B9E\u6D4B\u91CF\u4E3A0\u7684\u6837\u672C\u540C\u6837\u53C2\u4E0E\u5224\u5B9A` : `\u6709\u6548\u6837\u672C${values.length}\u6761\uFF0C\u5747\u503C${avg}ms\uFF0C\u8D85\u8FC7\u9608\u503C${threshold}ms`
    };
  }).sort((a, b) => a.pagePath.localeCompare(b.pagePath));
}
function judgeMeasuredTtfb(ttfb, threshold = DEFAULT_TTFB_THRESHOLD) {
  return ttfb <= threshold ? "\u8FBE\u6807" : "\u672A\u8FBE\u6807";
}
function getUrlDistribution(rows) {
  const map = /* @__PURE__ */ new Map();
  for (const row2 of rows) {
    const url = String(row2["\u8BF7\u6C42URL"] ?? "\u672A\u77E5");
    const ttfb = readMeasuredTtfb(row2["TTFB\u6BEB\u79D2"]);
    const resp = Number(row2["\u670D\u52A1\u54CD\u5E94"]) || 0;
    const existing = map.get(url) ?? { count: 0, measured: 0, totalTtfb: 0, errors: 0 };
    existing.count++;
    if (ttfb !== null) {
      existing.measured++;
      existing.totalTtfb += ttfb;
    }
    if (resp >= 400) existing.errors++;
    map.set(url, existing);
  }
  return Array.from(map.entries()).map(([url, data]) => ({
    url,
    count: data.count,
    measuredCount: data.measured,
    avgTtfb: data.measured > 0 ? Math.round(data.totalTtfb / data.measured) : null,
    errorRate: data.count > 0 ? Math.round(data.errors / data.count * 100) : 0
  })).sort((a, b) => b.count - a.count);
}

// frontend/src/data/modules.ts
var MODULES = [
  {
    key: "timeline",
    name: "\u52A0\u8F7D\u5E8F\u5217",
    entity: "\u52A0\u8F7D\u5E8F\u5217",
    desc: "\u8D1F\u8D23\u4EBA\u6838\u5BF9\u9875\u9762\u8DEF\u5F84\u4E0E\u5C31\u7EEA\u65F6\u523B\u540E\u6267\u884C\u8BB0\u5F55\u5E8F\u5217\u3002",
    fields: ["\u9875\u9762\u8DEF\u5F84", "\u8D77\u59CB\u65F6\u523B", "\u5C31\u7EEA\u65F6\u523B", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55\u5E8F\u5217", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55\u5E8F\u5217": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u52A0\u8F7D\u5E8F\u5217\u603B\u6570", "\u5F85\u786E\u8BA4\u52A0\u8F7D\u5E8F\u5217", "\u5DF2\u786E\u8BA4\u52A0\u8F7D\u5E8F\u5217"]
  },
  {
    key: "dns",
    name: "DNS\u89E3\u6790",
    entity: "DNS\u89E3\u6790",
    desc: "\u6838\u5BF9\u89E3\u6790\u57DF\u540D\u4E0E\u89E3\u6790\u8017\u65F6\u540E\u6267\u884C\u8BB0\u5F55\u89E3\u6790\u3002",
    fields: ["\u89E3\u6790\u57DF\u540D", "\u89E3\u6790\u8017\u65F6", "\u8FD4\u56DE\u5730\u5740", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55\u89E3\u6790", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55\u89E3\u6790": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["DNS\u89E3\u6790\u603B\u6570", "\u5F85\u786E\u8BA4DNS\u89E3\u6790", "\u5DF2\u786E\u8BA4DNS\u89E3\u6790"]
  },
  {
    key: "tcp",
    name: "TCP\u8FDE\u63A5",
    entity: "TCP\u8FDE\u63A5",
    desc: "\u6838\u5BF9\u76EE\u6807\u5730\u5740\u4E0E\u63E1\u624B\u8017\u65F6\u540E\u6267\u884C\u8BB0\u5F55\u8FDE\u63A5\u3002",
    fields: ["\u76EE\u6807\u5730\u5740", "\u63E1\u624B\u8017\u65F6", "\u590D\u7528\u6807\u8BB0", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55\u8FDE\u63A5", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55\u8FDE\u63A5": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["TCP\u8FDE\u63A5\u603B\u6570", "\u5F85\u786E\u8BA4TCP\u8FDE\u63A5", "\u5DF2\u786E\u8BA4TCP\u8FDE\u63A5"]
  },
  {
    key: "ssl",
    name: "TLS\u63E1\u624B",
    entity: "TLS\u63E1\u624B",
    desc: "\u6838\u5BF9\u8BC1\u4E66\u57DF\u540D\u4E0E\u63E1\u624B\u8017\u65F6\u540E\u6267\u884C\u8BB0\u5F55TLS\u3002",
    fields: ["\u8BC1\u4E66\u57DF\u540D", "\u534F\u8BAE\u7248\u672C", "\u63E1\u624B\u8017\u65F6", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55TLS", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55TLS": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["TLS\u63E1\u624B\u603B\u6570", "\u5F85\u786E\u8BA4TLS\u63E1\u624B", "\u5DF2\u786E\u8BA4TLS\u63E1\u624B"]
  },
  {
    key: "ttfb",
    name: "\u9996\u5B57\u8282\u65F6\u95F4",
    entity: "\u9996\u5B57\u8282\u65F6\u95F4",
    desc: "\u6838\u5BF9\u8BF7\u6C42URL\u4E0ETTFB\u6BEB\u79D2\u540E\u6267\u884C\u786E\u8BA4\u9996\u5B57\u8282\u3002",
    fields: ["\u8BF7\u6C42URL", "TTFB\u6BEB\u79D2", "\u670D\u52A1\u54CD\u5E94", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u786E\u8BA4\u9996\u5B57\u8282", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u786E\u8BA4\u9996\u5B57\u8282": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u9996\u5B57\u8282\u65F6\u95F4\u603B\u6570", "\u5F85\u786E\u8BA4\u9996\u5B57\u8282\u65F6\u95F4", "\u5DF2\u786E\u8BA4\u9996\u5B57\u8282\u65F6\u95F4"]
  },
  {
    key: "fcp",
    name: "\u9996\u6B21\u7ED8\u5236",
    entity: "\u9996\u6B21\u7ED8\u5236",
    desc: "\u6838\u5BF9\u7ED8\u5236\u5143\u7D20\u4E0E\u7ED8\u5236\u65F6\u523B\u540E\u6267\u884C\u8BB0\u5F55FCP\u3002",
    fields: ["\u7ED8\u5236\u5143\u7D20", "\u7ED8\u5236\u65F6\u523B", "\u5C4F\u5E55\u5360\u6BD4", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55FCP", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55FCP": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u9996\u6B21\u7ED8\u5236\u603B\u6570", "\u5F85\u786E\u8BA4\u9996\u6B21\u7ED8\u5236", "\u5DF2\u786E\u8BA4\u9996\u6B21\u7ED8\u5236"]
  },
  {
    key: "lcp",
    name: "\u6700\u5927\u7ED8\u5236",
    entity: "\u6700\u5927\u7ED8\u5236",
    desc: "\u6838\u5BF9\u5143\u7D20\u6807\u7B7E\u4E0E\u5448\u73B0\u65F6\u523B\u540E\u6267\u884C\u8BB0\u5F55LCP\u3002",
    fields: ["\u5143\u7D20\u6807\u7B7E", "\u5448\u73B0\u65F6\u523B", "\u52A0\u8F7D\u6765\u6E90", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55LCP", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55LCP": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u6700\u5927\u7ED8\u5236\u603B\u6570", "\u5F85\u786E\u8BA4\u6700\u5927\u7ED8\u5236", "\u5DF2\u786E\u8BA4\u6700\u5927\u7ED8\u5236"]
  },
  {
    key: "fid",
    name: "\u9996\u6B21\u8F93\u5165",
    entity: "\u9996\u6B21\u8F93\u5165",
    desc: "\u6838\u5BF9\u4E8B\u4EF6\u7C7B\u578B\u4E0E\u8F93\u5165\u5EF6\u8FDF\u540E\u6267\u884C\u8BB0\u5F55FID\u3002",
    fields: ["\u4E8B\u4EF6\u7C7B\u578B", "\u8F93\u5165\u5EF6\u8FDF", "\u5904\u7406\u8017\u65F6", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55FID", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55FID": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u9996\u6B21\u8F93\u5165\u603B\u6570", "\u5F85\u786E\u8BA4\u9996\u6B21\u8F93\u5165", "\u5DF2\u786E\u8BA4\u9996\u6B21\u8F93\u5165"]
  },
  {
    key: "tti",
    name: "\u4EA4\u4E92\u5C31\u7EEA",
    entity: "\u4EA4\u4E92\u5C31\u7EEA",
    desc: "\u6838\u5BF9\u5C31\u7EEA\u65F6\u523B\u4E0E\u957F\u4EFB\u52A1\u6570\u540E\u6267\u884C\u786E\u8BA4TTI\u3002",
    fields: ["\u5C31\u7EEA\u65F6\u523B", "\u957F\u4EFB\u52A1\u6570", "\u963B\u585E\u56E0\u7D20", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u786E\u8BA4TTI", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u786E\u8BA4TTI": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u4EA4\u4E92\u5C31\u7EEA\u603B\u6570", "\u5F85\u786E\u8BA4\u4EA4\u4E92\u5C31\u7EEA", "\u5DF2\u786E\u8BA4\u4EA4\u4E92\u5C31\u7EEA"]
  },
  {
    key: "slow",
    name: "\u6162\u8D44\u6E90",
    entity: "\u6162\u8D44\u6E90",
    desc: "\u6838\u5BF9\u8D44\u6E90\u8DEF\u5F84\u4E0E\u963B\u585E\u5F71\u54CD\u540E\u6267\u884C\u6807\u8BB0\u6162\u8D44\u6E90\u3002",
    fields: ["\u8D44\u6E90\u8DEF\u5F84", "\u52A0\u8F7D\u8017\u65F6", "\u963B\u585E\u5F71\u54CD", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u6807\u8BB0\u6162\u8D44\u6E90", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u6807\u8BB0\u6162\u8D44\u6E90": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u6162\u8D44\u6E90\u603B\u6570", "\u5F85\u786E\u8BA4\u6162\u8D44\u6E90", "\u5DF2\u786E\u8BA4\u6162\u8D44\u6E90"]
  },
  {
    key: "priority",
    name: "\u52A0\u8F7D\u4F18\u5148\u7EA7",
    entity: "\u52A0\u8F7D\u4F18\u5148\u7EA7",
    desc: "\u6838\u5BF9\u8D44\u6E90\u8DEF\u5F84\u4E0E\u8BF7\u6C42\u4F18\u5148\u7EA7\u540E\u6267\u884C\u786E\u8BA4\u4F18\u5148\u7EA7\u3002",
    fields: ["\u8D44\u6E90\u8DEF\u5F84", "\u8BF7\u6C42\u4F18\u5148\u7EA7", "\u83B7\u53D6\u6B21\u5E8F", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u786E\u8BA4\u4F18\u5148\u7EA7", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u786E\u8BA4\u4F18\u5148\u7EA7": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u52A0\u8F7D\u4F18\u5148\u7EA7\u603B\u6570", "\u5F85\u786E\u8BA4\u52A0\u8F7D\u4F18\u5148\u7EA7", "\u5DF2\u786E\u8BA4\u52A0\u8F7D\u4F18\u5148\u7EA7"]
  },
  {
    key: "block",
    name: "\u963B\u585E\u6E05\u5355",
    entity: "\u963B\u585E\u6E05\u5355",
    desc: "\u6838\u5BF9\u963B\u585E\u8D44\u6E90\u4E0E\u963B\u585E\u7C7B\u578B\u540E\u6267\u884C\u786E\u8BA4\u963B\u585E\u3002",
    fields: ["\u963B\u585E\u8D44\u6E90", "\u963B\u585E\u7C7B\u578B", "\u963B\u585E\u65F6\u957F", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u786E\u8BA4\u963B\u585E", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u786E\u8BA4\u963B\u585E": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u963B\u585E\u6E05\u5355\u603B\u6570", "\u5F85\u786E\u8BA4\u963B\u585E\u6E05\u5355", "\u5DF2\u786E\u8BA4\u963B\u585E\u6E05\u5355"]
  },
  {
    key: "render",
    name: "\u6E32\u67D3\u9636\u6BB5",
    entity: "\u6E32\u67D3\u9636\u6BB5",
    desc: "\u6838\u5BF9\u9636\u6BB5\u540D\u79F0\u4E0E\u7ED3\u675F\u65F6\u523B\u540E\u6267\u884C\u8BB0\u5F55\u6E32\u67D3\u3002",
    fields: ["\u9636\u6BB5\u540D\u79F0", "\u5F00\u59CB\u65F6\u523B", "\u7ED3\u675F\u65F6\u523B", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55\u6E32\u67D3", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55\u6E32\u67D3": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u6E32\u67D3\u9636\u6BB5\u603B\u6570", "\u5F85\u786E\u8BA4\u6E32\u67D3\u9636\u6BB5", "\u5DF2\u786E\u8BA4\u6E32\u67D3\u9636\u6BB5"]
  },
  {
    key: "gc",
    name: "\u5185\u5B58\u56DE\u6536",
    entity: "\u5185\u5B58\u56DE\u6536",
    desc: "\u6838\u5BF9\u56DE\u6536\u7C7B\u578B\u4E0E\u91CA\u653E\u4F53\u79EF\u540E\u6267\u884C\u8BB0\u5F55GC\u3002",
    fields: ["\u56DE\u6536\u7C7B\u578B", "\u56DE\u6536\u65F6\u523B", "\u91CA\u653E\u4F53\u79EF", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55GC", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55GC": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u5185\u5B58\u56DE\u6536\u603B\u6570", "\u5F85\u786E\u8BA4\u5185\u5B58\u56DE\u6536", "\u5DF2\u786E\u8BA4\u5185\u5B58\u56DE\u6536"]
  },
  {
    key: "event",
    name: "\u4E8B\u4EF6\u5904\u7406",
    entity: "\u4E8B\u4EF6\u5904\u7406",
    desc: "\u6838\u5BF9\u4E8B\u4EF6\u7C7B\u578B\u4E0E\u5904\u7406\u8017\u65F6\u540E\u6267\u884C\u8BB0\u5F55\u4E8B\u4EF6\u3002",
    fields: ["\u4E8B\u4EF6\u7C7B\u578B", "\u6355\u83B7\u65F6\u95F4", "\u5904\u7406\u8017\u65F6", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u8BB0\u5F55\u4E8B\u4EF6", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u8BB0\u5F55\u4E8B\u4EF6": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u4E8B\u4EF6\u5904\u7406\u603B\u6570", "\u5F85\u786E\u8BA4\u4E8B\u4EF6\u5904\u7406", "\u5DF2\u786E\u8BA4\u4E8B\u4EF6\u5904\u7406"]
  },
  {
    key: "summary",
    name: "\u805A\u5408\u5206\u6790",
    entity: "\u805A\u5408\u5206\u6790",
    desc: "\u6838\u5BF9\u9875\u9762\u8DEF\u5F84\u4E0E\u4E2D\u4F4D\u8017\u65F6\u540E\u6267\u884C\u53D1\u5E03\u6C47\u603B\u3002",
    fields: ["\u9875\u9762\u8DEF\u5F84", "\u91C7\u6837\u6B21\u6570", "\u4E2D\u4F4D\u8017\u65F6", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u53D1\u5E03\u6C47\u603B", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u53D1\u5E03\u6C47\u603B": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u805A\u5408\u5206\u6790\u603B\u6570", "\u5F85\u786E\u8BA4\u805A\u5408\u5206\u6790", "\u5DF2\u786E\u8BA4\u805A\u5408\u5206\u6790"]
  },
  {
    key: "threshold",
    name: "\u9608\u503C\u76D1\u63A7",
    entity: "\u9608\u503C\u76D1\u63A7",
    desc: "\u6838\u5BF9\u6307\u6807\u540D\u79F0\u4E0E\u8FBE\u6807\u5224\u5B9A\u540E\u6267\u884C\u786E\u8BA4\u9608\u503C\u3002",
    fields: ["\u6307\u6807\u540D\u79F0", "\u9884\u8BBE\u9608\u503C", "\u8FBE\u6807\u5224\u5B9A", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u786E\u8BA4\u9608\u503C", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u786E\u8BA4\u9608\u503C": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u9608\u503C\u76D1\u63A7\u603B\u6570", "\u5F85\u786E\u8BA4\u9608\u503C\u76D1\u63A7", "\u5DF2\u786E\u8BA4\u9608\u503C\u76D1\u63A7"]
  },
  {
    key: "export",
    name: "\u5BFC\u51FA\u62A5\u544A",
    entity: "\u5BFC\u51FA\u62A5\u544A",
    desc: "\u6838\u5BF9\u62A5\u544A\u683C\u5F0F\u4E0E\u8986\u76D6\u65E5\u671F\u540E\u6267\u884C\u5BFC\u51FA\u62A5\u544A\u3002",
    fields: ["\u62A5\u544A\u683C\u5F0F", "\u8986\u76D6\u65E5\u671F", "\u751F\u6210\u65F6\u523B", "\u767B\u8BB0\u7F16\u53F7", "\u8D1F\u8D23\u4EBA", "\u751F\u6548\u7248\u672C", "\u9644\u6CE8"],
    statuses: ["\u8349\u7A3F", "\u5F85\u786E\u8BA4", "\u5DF2\u786E\u8BA4", "\u5DF2\u64A4\u56DE"],
    actions: ["\u5BFC\u51FA\u62A5\u544A", "\u63D0\u4EA4\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55"],
    hold: null,
    actionTargets: { "\u5BFC\u51FA\u62A5\u544A": "\u5DF2\u786E\u8BA4", "\u63D0\u4EA4\u786E\u8BA4": "\u5F85\u786E\u8BA4", "\u64A4\u56DE\u8BB0\u5F55": "\u5DF2\u64A4\u56DE" },
    metrics: ["\u5BFC\u51FA\u62A5\u544A\u603B\u6570", "\u5F85\u786E\u8BA4\u5BFC\u51FA\u62A5\u544A", "\u5DF2\u786E\u8BA4\u5BFC\u51FA\u62A5\u544A"]
  }
];
var MODULE_BY_KEY = new Map(
  MODULES.map((item) => [item.key, item])
);

// frontend/src/data/seed.ts
var SEED_ROWS = {
  "timeline": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/dashboard",
      "\u8D77\u59CB\u65F6\u523B": "0",
      "\u5C31\u7EEA\u65F6\u523B": "3200",
      "\u767B\u8BB0\u7F16\u53F7": "TIME-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u9996\u9875\u4EEA\u8868\u76D8\u52A0\u8F7D\u5E8F\u5217"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/products",
      "\u8D77\u59CB\u65F6\u523B": "0",
      "\u5C31\u7EEA\u65F6\u523B": "4800",
      "\u767B\u8BB0\u7F16\u53F7": "TIME-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u5546\u54C1\u5217\u8868\u9875\u52A0\u8F7D\u8F83\u6162"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/checkout",
      "\u8D77\u59CB\u65F6\u523B": "0",
      "\u5C31\u7EEA\u65F6\u523B": "5600",
      "\u767B\u8BB0\u7F16\u53F7": "TIME-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u7ED3\u7B97\u9875\u52A0\u8F7D\u6700\u6162"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/profile",
      "\u8D77\u59CB\u65F6\u523B": "0",
      "\u5C31\u7EEA\u65F6\u523B": "2100",
      "\u767B\u8BB0\u7F16\u53F7": "TIME-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u4E2A\u4EBA\u4E2D\u5FC3\u5F85\u5BA1\u6838"
    },
    {
      "id": 5,
      "status": "\u8349\u7A3F",
      "pending": true,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/search",
      "\u8D77\u59CB\u65F6\u523B": "0",
      "\u5C31\u7EEA\u65F6\u523B": "1800",
      "\u767B\u8BB0\u7F16\u53F7": "TIME-0005",
      "\u8D1F\u8D23\u4EBA": "\u9648\u6653",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u641C\u7D22\u9875\u8349\u7A3F"
    },
    {
      "id": 6,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/report",
      "\u8D77\u59CB\u65F6\u523B": "0",
      "\u5C31\u7EEA\u65F6\u523B": "900",
      "\u767B\u8BB0\u7F16\u53F7": "TIME-0006",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.1",
      "\u9644\u6CE8": "\u4E1A\u52A1\u62A5\u544A\u9875\u52A0\u8F7D\u5E8F\u5217"
    },
    {
      "id": 7,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/unmeasured",
      "\u8D77\u59CB\u65F6\u523B": "0",
      "\u5C31\u7EEA\u65F6\u523B": "1400",
      "\u767B\u8BB0\u7F16\u53F7": "TIME-0007",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.1",
      "\u9644\u6CE8": "\u5F85\u8865\u9996\u5B57\u8282\u6837\u672C\u7684\u9875\u9762"
    }
  ],
  "dns": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u89E3\u6790\u57DF\u540D": "api.example.com",
      "\u89E3\u6790\u8017\u65F6": "42",
      "\u8FD4\u56DE\u5730\u5740": "192.168.1.100,10.0.0.1",
      "\u767B\u8BB0\u7F16\u53F7": "DNS-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u4E3BAPI\u57DF\u540D\u89E3\u6790"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u89E3\u6790\u57DF\u540D": "cdn.example.com",
      "\u89E3\u6790\u8017\u65F6": "15",
      "\u8FD4\u56DE\u5730\u5740": "203.0.113.50",
      "\u767B\u8BB0\u7F16\u53F7": "DNS-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "CDN\u57DF\u540D\u89E3\u6790\u5F88\u5FEB"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u89E3\u6790\u57DF\u540D": "analytics.example.com",
      "\u89E3\u6790\u8017\u65F6": "280",
      "\u8FD4\u56DE\u5730\u5740": "198.51.100.20",
      "\u767B\u8BB0\u7F16\u53F7": "DNS-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5206\u6790\u670D\u52A1\u89E3\u6790\u504F\u6162"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u89E3\u6790\u57DF\u540D": "images.example.com",
      "\u89E3\u6790\u8017\u65F6": "68",
      "\u8FD4\u56DE\u5730\u5740": "192.0.2.80",
      "\u767B\u8BB0\u7F16\u53F7": "DNS-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u56FE\u7247\u57DF\u540D\u65B0\u63A5\u5165"
    }
  ],
  "tcp": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u76EE\u6807\u5730\u5740": "api.example.com:443",
      "\u63E1\u624B\u8017\u65F6": "25",
      "\u590D\u7528\u6807\u8BB0": "\u662F",
      "\u767B\u8BB0\u7F16\u53F7": "TCP-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "API\u8FDE\u63A5\u590D\u7528"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u76EE\u6807\u5730\u5740": "cdn.example.com:443",
      "\u63E1\u624B\u8017\u65F6": "12",
      "\u590D\u7528\u6807\u8BB0": "\u662F",
      "\u767B\u8BB0\u7F16\u53F7": "TCP-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "CDN\u8FDE\u63A5\u590D\u7528"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u76EE\u6807\u5730\u5740": "analytics.example.com:443",
      "\u63E1\u624B\u8017\u65F6": "85",
      "\u590D\u7528\u6807\u8BB0": "\u5426",
      "\u767B\u8BB0\u7F16\u53F7": "TCP-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5206\u6790\u670D\u52A1\u9700\u65B0\u5EFA\u8FDE\u63A5"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u76EE\u6807\u5730\u5740": "images.example.com:443",
      "\u63E1\u624B\u8017\u65F6": "18",
      "\u590D\u7528\u6807\u8BB0": "\u662F",
      "\u767B\u8BB0\u7F16\u53F7": "TCP-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u56FE\u7247CDN\u65B0\u8FDE\u63A5"
    }
  ],
  "ssl": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8BC1\u4E66\u57DF\u540D": "api.example.com",
      "\u534F\u8BAE\u7248\u672C": "TLS 1.3",
      "\u63E1\u624B\u8017\u65F6": "45",
      "\u767B\u8BB0\u7F16\u53F7": "SSL-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "TLS 1.3\u4F18\u79C0"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8BC1\u4E66\u57DF\u540D": "cdn.example.com",
      "\u534F\u8BAE\u7248\u672C": "TLS 1.3",
      "\u63E1\u624B\u8017\u65F6": "30",
      "\u767B\u8BB0\u7F16\u53F7": "SSL-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "CDN TLS\u6027\u80FD\u4F73"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8BC1\u4E66\u57DF\u540D": "analytics.example.com",
      "\u534F\u8BAE\u7248\u672C": "TLS 1.2",
      "\u63E1\u624B\u8017\u65F6": "120",
      "\u767B\u8BB0\u7F16\u53F7": "SSL-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u9700\u5347\u7EA7TLS 1.3"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u8BC1\u4E66\u57DF\u540D": "images.example.com",
      "\u534F\u8BAE\u7248\u672C": "TLS 1.3",
      "\u63E1\u624B\u8017\u65F6": "38",
      "\u767B\u8BB0\u7F16\u53F7": "SSL-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u5F85\u5BA1\u6838TLS\u914D\u7F6E"
    }
  ],
  "ttfb": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8BF7\u6C42URL": "/api/dashboard",
      "TTFB\u6BEB\u79D2": "120",
      "\u670D\u52A1\u54CD\u5E94": "200",
      "\u767B\u8BB0\u7F16\u53F7": "TTFB-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u4EEA\u8868\u76D8API\u6B63\u5E38"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u8BF7\u6C42URL": "/api/products",
      "TTFB\u6BEB\u79D2": "850",
      "\u670D\u52A1\u54CD\u5E94": "200",
      "\u767B\u8BB0\u7F16\u53F7": "TTFB-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u5546\u54C1\u5217\u8868API TTFB\u504F\u9AD8"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8BF7\u6C42URL": "/api/search",
      "TTFB\u6BEB\u79D2": "95",
      "\u670D\u52A1\u54CD\u5E94": "200",
      "\u767B\u8BB0\u7F16\u53F7": "TTFB-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u641C\u7D22API\u5FEB\u901F"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": true,
      "\u8BF7\u6C42URL": "/api/analytics",
      "TTFB\u6BEB\u79D2": "2200",
      "\u670D\u52A1\u54CD\u5E94": "503",
      "\u767B\u8BB0\u7F16\u53F7": "TTFB-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u5206\u6790\u670D\u52A1\u8D85\u65F6\u9700\u5173\u6CE8"
    },
    {
      "id": 5,
      "status": "\u8349\u7A3F",
      "pending": true,
      "abnormal": false,
      "\u8BF7\u6C42URL": "/api/profile",
      "TTFB\u6BEB\u79D2": "160",
      "\u670D\u52A1\u54CD\u5E94": "200",
      "\u767B\u8BB0\u7F16\u53F7": "TTFB-0005",
      "\u8D1F\u8D23\u4EBA": "\u9648\u6653",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u7528\u6237\u4FE1\u606FAPI\u8349\u7A3F"
    },
    {
      // 真实测到 0 毫秒的有效样本：必须按 0ms 入算，仍有资格参与达标判定。
      "id": 6,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8BF7\u6C42URL": "/report",
      "TTFB\u6BEB\u79D2": "0",
      "\u670D\u52A1\u54CD\u5E94": "200",
      "\u767B\u8BB0\u7F16\u53F7": "TTFB-0006",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.1",
      "\u9644\u6CE8": "\u73B0\u573A\u9996\u5B57\u8282\u8BFB\u6570\xB7\u7B2C\u4E00\u6279\uFF1A\u7F13\u5B58\u547D\u4E2D\uFF0C\u771F\u5B9ETTFB\u4E3A0\u6BEB\u79D2"
    }
    // /unmeasured 刻意不放任何首字节样本：聚合时应保持「未测·待核」，而不是显示成 0ms。
  ],
  "fcp": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u7ED8\u5236\u5143\u7D20": "header-logo",
      "\u7ED8\u5236\u65F6\u523B": "1200",
      "\u5C4F\u5E55\u5360\u6BD4": "8%",
      "\u767B\u8BB0\u7F16\u53F7": "FCP-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u9876\u90E8logo\u9996\u6B21\u7ED8\u5236"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u7ED8\u5236\u5143\u7D20": "hero-banner",
      "\u7ED8\u5236\u65F6\u523B": "1800",
      "\u5C4F\u5E55\u5360\u6BD4": "45%",
      "\u767B\u8BB0\u7F16\u53F7": "FCP-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u9996\u9875\u4E3B\u56FE\u7ED8\u5236"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u7ED8\u5236\u5143\u7D20": "nav-menu",
      "\u7ED8\u5236\u65F6\u523B": "850",
      "\u5C4F\u5E55\u5360\u6BD4": "15%",
      "\u767B\u8BB0\u7F16\u53F7": "FCP-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5BFC\u822A\u83DC\u5355\u5FEB\u901F\u7ED8\u5236"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u7ED8\u5236\u5143\u7D20": "product-grid",
      "\u7ED8\u5236\u65F6\u523B": "2500",
      "\u5C4F\u5E55\u5360\u6BD4": "60%",
      "\u767B\u8BB0\u7F16\u53F7": "FCP-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u5546\u54C1\u7F51\u683C\u7ED8\u5236\u504F\u6162"
    }
  ],
  "lcp": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u5143\u7D20\u6807\u7B7E": "img.hero-banner",
      "\u5448\u73B0\u65F6\u523B": "3200",
      "\u52A0\u8F7D\u6765\u6E90": "CDN",
      "\u767B\u8BB0\u7F16\u53F7": "LCP-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u4E3B\u56FECDN\u52A0\u8F7D"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u5143\u7D20\u6807\u7B7E": "div.product-grid",
      "\u5448\u73B0\u65F6\u523B": "4100",
      "\u52A0\u8F7D\u6765\u6E90": "\u7F51\u7EDC",
      "\u767B\u8BB0\u7F16\u53F7": "LCP-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u5546\u54C1\u7F51\u683C\u5448\u73B0\u4EE3\u5165"
    },
    {
      "id": 3,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u5143\u7D20\u6807\u7B7E": "img.carousel-main",
      "\u5448\u73B0\u65F6\u523B": "2800",
      "\u52A0\u8F7D\u6765\u6E90": "\u9884\u52A0\u8F7D",
      "\u767B\u8BB0\u7F16\u53F7": "LCP-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u8F6E\u64AD\u56FE\u9884\u52A0\u8F7D\u6548\u679C\u4F73"
    },
    {
      "id": 4,
      "status": "\u8349\u7A3F",
      "pending": true,
      "abnormal": false,
      "\u5143\u7D20\u6807\u7B7E": "video.promo",
      "\u5448\u73B0\u65F6\u523B": "6500",
      "\u52A0\u8F7D\u6765\u6E90": "\u7F51\u7EDC",
      "\u767B\u8BB0\u7F16\u53F7": "LCP-0004",
      "\u8D1F\u8D23\u4EBA": "\u9648\u6653",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u89C6\u9891\u8D44\u6E90LCP\u8FC7\u5927"
    }
  ],
  "fid": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u4E8B\u4EF6\u7C7B\u578B": "click",
      "\u8F93\u5165\u5EF6\u8FDF": "45",
      "\u5904\u7406\u8017\u65F6": "12",
      "\u767B\u8BB0\u7F16\u53F7": "FID-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u6309\u94AE\u70B9\u51FB\u54CD\u5E94\u5FEB"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u4E8B\u4EF6\u7C7B\u578B": "keydown",
      "\u8F93\u5165\u5EF6\u8FDF": "85",
      "\u5904\u7406\u8017\u65F6": "8",
      "\u767B\u8BB0\u7F16\u53F7": "FID-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u641C\u7D22\u6846\u8F93\u5165\u6B63\u5E38"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u4E8B\u4EF6\u7C7B\u578B": "scroll",
      "\u8F93\u5165\u5EF6\u8FDF": "320",
      "\u5904\u7406\u8017\u65F6": "65",
      "\u767B\u8BB0\u7F16\u53F7": "FID-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u6EDA\u52A8\u5EF6\u8FDF\u9700\u4F18\u5316"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u4E8B\u4EF6\u7C7B\u578B": "touchstart",
      "\u8F93\u5165\u5EF6\u8FDF": "55",
      "\u5904\u7406\u8017\u65F6": "16",
      "\u767B\u8BB0\u7F16\u53F7": "FID-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u79FB\u52A8\u7AEF\u89E6\u63A7\u826F\u597D"
    }
  ],
  "tti": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u5C31\u7EEA\u65F6\u523B": "3800",
      "\u957F\u4EFB\u52A1\u6570": "3",
      "\u963B\u585E\u56E0\u7D20": "\u5927\u578BJS\u89E3\u6790",
      "\u767B\u8BB0\u7F16\u53F7": "TTI-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u4EEA\u8868\u76D8\u4EA4\u4E92\u5C31\u7EEA\u8FBE\u6807"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u5C31\u7EEA\u65F6\u523B": "7500",
      "\u957F\u4EFB\u52A1\u6570": "12",
      "\u963B\u585E\u56E0\u7D20": "\u7B2C\u4E09\u65B9\u811A\u672CSDK",
      "\u767B\u8BB0\u7F16\u53F7": "TTI-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u5927\u91CF\u957F\u4EFB\u52A1\u963B\u585ETTI"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u5C31\u7EEA\u65F6\u523B": "4200",
      "\u957F\u4EFB\u52A1\u6570": "5",
      "\u963B\u585E\u56E0\u7D20": "\u56FE\u7247\u61D2\u52A0\u8F7D\u521D\u59CB\u5316",
      "\u767B\u8BB0\u7F16\u53F7": "TTI-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u61D2\u52A0\u8F7D\u5F71\u54CDTTI"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u5C31\u7EEA\u65F6\u523B": "3100",
      "\u957F\u4EFB\u52A1\u6570": "2",
      "\u963B\u585E\u56E0\u7D20": "CSS\u52A8\u753B\u5F15\u64CE\u542F\u52A8",
      "\u767B\u8BB0\u7F16\u53F7": "TTI-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u52A8\u753B\u4F18\u5316\u540ETTI\u6539\u5584"
    }
  ],
  "slow": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u8D44\u6E90\u8DEF\u5F84": "/assets/vendor-bundle.js",
      "\u52A0\u8F7D\u8017\u65F6": "4800",
      "\u963B\u585E\u5F71\u54CD": "\u963B\u585E\u9996\u5C4F\u6E32\u67D3\u7EA64.8\u79D2",
      "\u767B\u8BB0\u7F16\u53F7": "SLOW-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "vendor\u5305\u8FC7\u5927\u9700\u62C6\u5305"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u8D44\u6E90\u8DEF\u5F84": "https://cdn.example.com/hero-image.jpg",
      "\u52A0\u8F7D\u8017\u65F6": "3500",
      "\u963B\u585E\u5F71\u54CD": "LCP\u4E25\u91CD\u5EF6\u8FDF",
      "\u767B\u8BB0\u7F16\u53F7": "SLOW-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u4E3B\u56FE\u672A\u538B\u7F29\u5F71\u54CDLCP"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8D44\u6E90\u8DEF\u5F84": "/assets/styles.css",
      "\u52A0\u8F7D\u8017\u65F6": "980",
      "\u963B\u585E\u5F71\u54CD": "CSS\u963B\u585E\u89E3\u6790",
      "\u767B\u8BB0\u7F16\u53F7": "SLOW-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "CSS\u6587\u4EF6\u9002\u4E2D"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u8D44\u6E90\u8DEF\u5F84": "https://analytics.example.com/sdk.js",
      "\u52A0\u8F7D\u8017\u65F6": "2200",
      "\u963B\u585E\u5F71\u54CD": "\u5206\u6790SDK\u5EF6\u8FDF\u6587\u6863\u89E3\u6790",
      "\u767B\u8BB0\u7F16\u53F7": "SLOW-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u7B2C\u4E09\u65B9SDK\u5F71\u54CD\u52A0\u8F7D"
    }
  ],
  "priority": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8D44\u6E90\u8DEF\u5F84": "/assets/main.js",
      "\u8BF7\u6C42\u4F18\u5148\u7EA7": "High",
      "\u83B7\u53D6\u6B21\u5E8F": "1",
      "\u767B\u8BB0\u7F16\u53F7": "PRIO-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u4E3BJS\u9AD8\u4F18\u5148\u7EA7"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u8D44\u6E90\u8DEF\u5F84": "/assets/styles.css",
      "\u8BF7\u6C42\u4F18\u5148\u7EA7": "Highest",
      "\u83B7\u53D6\u6B21\u5E8F": "2",
      "\u767B\u8BB0\u7F16\u53F7": "PRIO-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "CSS\u6700\u9AD8\u4F18\u5148\u7EA7"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u8D44\u6E90\u8DEF\u5F84": "/assets/font.woff2",
      "\u8BF7\u6C42\u4F18\u5148\u7EA7": "Low",
      "\u83B7\u53D6\u6B21\u5E8F": "5",
      "\u767B\u8BB0\u7F16\u53F7": "PRIO-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5B57\u4F53\u4F18\u5148\u7EA7\u9700\u63D0\u5347"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u8D44\u6E90\u8DEF\u5F84": "/assets/analytics.js",
      "\u8BF7\u6C42\u4F18\u5148\u7EA7": "Lowest",
      "\u83B7\u53D6\u6B21\u5E8F": "8",
      "\u767B\u8BB0\u7F16\u53F7": "PRIO-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u5206\u6790\u811A\u672C\u6700\u4F4E\u4F18\u5148\u7EA7\u6B63\u786E"
    }
  ],
  "block": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u963B\u585E\u8D44\u6E90": "/assets/vendor-bundle.js",
      "\u963B\u585E\u7C7B\u578B": "Render-blocking",
      "\u963B\u585E\u65F6\u957F": "3500",
      "\u767B\u8BB0\u7F16\u53F7": "BLOC-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "vendor\u5305\u963B\u585E\u6E32\u67D3"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u963B\u585E\u8D44\u6E90": "/assets/styles.css",
      "\u963B\u585E\u7C7B\u578B": "Style-blocking",
      "\u963B\u585E\u65F6\u957F": "450",
      "\u767B\u8BB0\u7F16\u53F7": "BLOC-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "CSS\u963B\u585E\u6837\u5F0F\u4F46\u53EF\u63A5\u53D7"
    },
    {
      "id": 3,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": true,
      "\u963B\u585E\u8D44\u6E90": "https://fonts.googleapis.com/css",
      "\u963B\u585E\u7C7B\u578B": "Font-blocking",
      "\u963B\u585E\u65F6\u957F": "1200",
      "\u767B\u8BB0\u7F16\u53F7": "BLOC-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5916\u90E8\u5B57\u4F53\u963B\u585E"
    },
    {
      "id": 4,
      "status": "\u8349\u7A3F",
      "pending": true,
      "abnormal": false,
      "\u963B\u585E\u8D44\u6E90": "/assets/lazy-module.js",
      "\u963B\u585E\u7C7B\u578B": "Parser-blocking",
      "\u963B\u585E\u65F6\u957F": "250",
      "\u767B\u8BB0\u7F16\u53F7": "BLOC-0004",
      "\u8D1F\u8D23\u4EBA": "\u9648\u6653",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u61D2\u52A0\u8F7D\u6A21\u5757\u89E3\u6790\u963B\u585E"
    }
  ],
  "render": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9636\u6BB5\u540D\u79F0": "parse_html",
      "\u5F00\u59CB\u65F6\u523B": "200",
      "\u7ED3\u675F\u65F6\u523B": "680",
      "\u767B\u8BB0\u7F16\u53F7": "REND-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "HTML\u89E3\u6790480ms"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9636\u6BB5\u540D\u79F0": "style_recalc",
      "\u5F00\u59CB\u65F6\u523B": "700",
      "\u7ED3\u675F\u65F6\u523B": "950",
      "\u767B\u8BB0\u7F16\u53F7": "REND-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u6837\u5F0F\u91CD\u7B97250ms"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u9636\u6BB5\u540D\u79F0": "layout",
      "\u5F00\u59CB\u65F6\u523B": "960",
      "\u7ED3\u675F\u65F6\u523B": "1800",
      "\u767B\u8BB0\u7F16\u53F7": "REND-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5E03\u5C40\u8BA1\u7B97840ms\u504F\u6162"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u9636\u6BB5\u540D\u79F0": "paint",
      "\u5F00\u59CB\u65F6\u523B": "1810",
      "\u7ED3\u675F\u65F6\u523B": "2100",
      "\u767B\u8BB0\u7F16\u53F7": "REND-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u7ED8\u5236\u9636\u6BB5290ms\u6B63\u5E38"
    },
    {
      "id": 5,
      "status": "\u8349\u7A3F",
      "pending": true,
      "abnormal": false,
      "\u9636\u6BB5\u540D\u79F0": "composite",
      "\u5F00\u59CB\u65F6\u523B": "2110",
      "\u7ED3\u675F\u65F6\u523B": "2380",
      "\u767B\u8BB0\u7F16\u53F7": "REND-0005",
      "\u8D1F\u8D23\u4EBA": "\u9648\u6653",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u5408\u6210\u9636\u6BB5270ms"
    }
  ],
  "gc": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u56DE\u6536\u7C7B\u578B": "Minor GC",
      "\u56DE\u6536\u65F6\u523B": "1500",
      "\u91CA\u653E\u4F53\u79EF": "32MB",
      "\u767B\u8BB0\u7F16\u53F7": "GC-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u65B0\u751F\u4EE3\u56DE\u6536"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u56DE\u6536\u7C7B\u578B": "Scavenge",
      "\u56DE\u6536\u65F6\u523B": "3800",
      "\u91CA\u653E\u4F53\u79EF": "48MB",
      "\u767B\u8BB0\u7F16\u53F7": "GC-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u6E05\u9664\u56DE\u6536\u6709\u6548"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u56DE\u6536\u7C7B\u578B": "Mark-Sweep",
      "\u56DE\u6536\u65F6\u523B": "5500",
      "\u91CA\u653E\u4F53\u79EF": "256MB",
      "\u767B\u8BB0\u7F16\u53F7": "GC-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5168\u91CF\u6807\u8BB0\u6E05\u9664\u8017\u65F6\u6CE8\u610F"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u56DE\u6536\u7C7B\u578B": "Incremental GC",
      "\u56DE\u6536\u65F6\u523B": "7200",
      "\u91CA\u653E\u4F53\u79EF": "64MB",
      "\u767B\u8BB0\u7F16\u53F7": "GC-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u589E\u91CF\u56DE\u6536\u51CF\u5C11\u5361\u987F"
    }
  ],
  "event": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u4E8B\u4EF6\u7C7B\u578B": "click",
      "\u6355\u83B7\u65F6\u95F4": "2026-09-01",
      "\u5904\u7406\u8017\u65F6": "15",
      "\u767B\u8BB0\u7F16\u53F7": "EVEN-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u70B9\u51FB\u4E8B\u4EF6\u54CD\u5E94<16ms"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u4E8B\u4EF6\u7C7B\u578B": "scroll",
      "\u6355\u83B7\u65F6\u95F4": "2026-09-02",
      "\u5904\u7406\u8017\u65F6": "62",
      "\u767B\u8BB0\u7F16\u53F7": "EVEN-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u6EDA\u52A8\u4E8B\u4EF6\u9700\u8981\u8282\u6D41\u4F18\u5316"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u4E8B\u4EF6\u7C7B\u578B": "input",
      "\u6355\u83B7\u65F6\u95F4": "2026-09-03",
      "\u5904\u7406\u8017\u65F6": "8",
      "\u767B\u8BB0\u7F16\u53F7": "EVEN-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u8F93\u5165\u4E8B\u4EF6\u5FEB\u901F"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": true,
      "\u4E8B\u4EF6\u7C7B\u578B": "resize",
      "\u6355\u83B7\u65F6\u95F4": "2026-09-04",
      "\u5904\u7406\u8017\u65F6": "220",
      "\u767B\u8BB0\u7F16\u53F7": "EVEN-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u7A97\u53E3\u7F29\u653E\u4E8B\u4EF6\u9700\u4F18\u5316"
    }
  ],
  "summary": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/dashboard",
      "\u91C7\u6837\u6B21\u6570": "150",
      "\u4E2D\u4F4D\u8017\u65F6": "3100",
      "\u767B\u8BB0\u7F16\u53F7": "SUMM-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u4EEA\u8868\u76D8\u805A\u5408150\u6B21\u91C7\u6837"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/products",
      "\u91C7\u6837\u6B21\u6570": "200",
      "\u4E2D\u4F4D\u8017\u65F6": "4500",
      "\u767B\u8BB0\u7F16\u53F7": "SUMM-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u5546\u54C1\u9875\u4E2D\u4F4D\u8017\u65F6\u504F\u9AD8"
    },
    {
      "id": 3,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/checkout",
      "\u91C7\u6837\u6B21\u6570": "80",
      "\u4E2D\u4F4D\u8017\u65F6": "5200",
      "\u767B\u8BB0\u7F16\u53F7": "SUMM-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u7ED3\u7B97\u9875\u91C7\u6837\u8F83\u5C11"
    },
    {
      "id": 4,
      "status": "\u8349\u7A3F",
      "pending": true,
      "abnormal": false,
      "\u9875\u9762\u8DEF\u5F84": "/search",
      "\u91C7\u6837\u6B21\u6570": "60",
      "\u4E2D\u4F4D\u8017\u65F6": "1800",
      "\u767B\u8BB0\u7F16\u53F7": "SUMM-0004",
      "\u8D1F\u8D23\u4EBA": "\u9648\u6653",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u641C\u7D22\u9875\u6027\u80FD\u6700\u4F73"
    }
  ],
  "threshold": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u6307\u6807\u540D\u79F0": "LCP",
      "\u9884\u8BBE\u9608\u503C": "2500",
      "\u8FBE\u6807\u5224\u5B9A": "\u672A\u8FBE\u6807",
      "\u767B\u8BB0\u7F16\u53F7": "THRE-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "LCP 3200ms\u672A\u8FBE2500ms\u6807\u51C6"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u6307\u6807\u540D\u79F0": "FID",
      "\u9884\u8BBE\u9608\u503C": "100",
      "\u8FBE\u6807\u5224\u5B9A": "\u8FBE\u6807",
      "\u767B\u8BB0\u7F16\u53F7": "THRE-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "FID 45ms\u8FBE\u6807"
    },
    {
      "id": 3,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": true,
      "\u6307\u6807\u540D\u79F0": "TTFB",
      "\u9884\u8BBE\u9608\u503C": "800",
      "\u8FBE\u6807\u5224\u5B9A": "\u672A\u8FBE\u6807",
      "\u767B\u8BB0\u7F16\u53F7": "THRE-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "TTFB 850ms\u672A\u8FBE\u6807"
    },
    {
      "id": 4,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u6307\u6807\u540D\u79F0": "TTI",
      "\u9884\u8BBE\u9608\u503C": "3800",
      "\u8FBE\u6807\u5224\u5B9A": "\u672A\u8FBE\u6807",
      "\u767B\u8BB0\u7F16\u53F7": "THRE-0004",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "TTI 7500ms\u4E25\u91CD\u672A\u8FBE\u6807"
    }
  ],
  "export": [
    {
      "id": 1,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u62A5\u544A\u683C\u5F0F": "CSV",
      "\u8986\u76D6\u65E5\u671F": "2026-09-01",
      "\u751F\u6210\u65F6\u523B": "2026-09-01T18:30:00",
      "\u767B\u8BB0\u7F16\u53F7": "EXPO-0001",
      "\u8D1F\u8D23\u4EBA": "\u738B\u9E4F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "\u65E5\u5EA6\u6027\u80FD\u6570\u636ECSV\u5BFC\u51FA"
    },
    {
      "id": 2,
      "status": "\u5DF2\u786E\u8BA4",
      "pending": false,
      "abnormal": false,
      "\u62A5\u544A\u683C\u5F0F": "JSON",
      "\u8986\u76D6\u65E5\u671F": "2026-09-01",
      "\u751F\u6210\u65F6\u523B": "2026-09-01T19:00:00",
      "\u767B\u8BB0\u7F16\u53F7": "EXPO-0002",
      "\u8D1F\u8D23\u4EBA": "\u674E\u654F",
      "\u751F\u6548\u7248\u672C": "v2.3.1",
      "\u9644\u6CE8": "JSON\u683C\u5F0F\u5B8C\u6574\u5BFC\u51FA"
    },
    {
      "id": 3,
      "status": "\u5F85\u786E\u8BA4",
      "pending": true,
      "abnormal": false,
      "\u62A5\u544A\u683C\u5F0F": "PDF",
      "\u8986\u76D6\u65E5\u671F": "2026-09-02",
      "\u751F\u6210\u65F6\u523B": "2026-09-02T09:15:00",
      "\u767B\u8BB0\u7F16\u53F7": "EXPO-0003",
      "\u8D1F\u8D23\u4EBA": "\u8D75\u521A",
      "\u751F\u6548\u7248\u672C": "v2.3.0",
      "\u9644\u6CE8": "\u5468\u62A5PDF\u5F85\u786E\u8BA4"
    },
    {
      "id": 4,
      "status": "\u8349\u7A3F",
      "pending": true,
      "abnormal": false,
      "\u62A5\u544A\u683C\u5F0F": "Excel",
      "\u8986\u76D6\u65E5\u671F": "2026-09-03",
      "\u751F\u6210\u65F6\u523B": "2026-09-03T14:00:00",
      "\u767B\u8BB0\u7F16\u53F7": "EXPO-0004",
      "\u8D1F\u8D23\u4EBA": "\u9648\u6653",
      "\u751F\u6548\u7248\u672C": "v2.4.0",
      "\u9644\u6CE8": "\u5B63\u5EA6\u62A5\u544A\u8349\u7A3F"
    }
  ]
};

// frontend/src/data/local-store.ts
var STORAGE_KEY = "load-timeline:entries";
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function readStorage() {
  const fallback = clone(SEED_ROWS);
  if (typeof window === "undefined" || !window.localStorage) {
    return fallback;
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw);
    return { ...fallback, ...parsed };
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
    return fallback;
  }
}
var cache = null;
function allRows() {
  if (cache === null) {
    cache = readStorage();
  }
  return cache;
}
function listRows(key) {
  return allRows()[key] ?? [];
}
function saveRows(key, rows) {
  const next = { ...allRows(), [key]: rows };
  cache = next;
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
}
function resetRows(key) {
  const rows = clone(SEED_ROWS[key] ?? []);
  saveRows(key, rows);
  return rows;
}

// frontend/src/api/local-service.ts
function filterRows(rows, filters) {
  const pairs = Object.entries(filters).filter(([, value]) => value.trim() !== "");
  if (pairs.length === 0) {
    return rows;
  }
  return rows.filter(
    (row2) => pairs.every(([field, value]) => String(row2[field] ?? "").includes(value.trim()))
  );
}
function listEntries(key, filters = {}) {
  const matched = filterRows(listRows(key), filters);
  return { items: matched, total: matched.length, page: 1, size: matched.length };
}
function resetModule(key) {
  resetRows(key);
  return listEntries(key);
}
function aggregateByPagePath() {
  const data = allRows();
  const map = /* @__PURE__ */ new Map();
  const getOrCreate = (key) => {
    if (!map.has(key)) {
      map.set(key, {
        timelineCount: 0,
        dnsCount: 0,
        tcpCount: 0,
        sslCount: 0,
        ttfbSum: 0,
        ttfbCount: 0,
        fcpSum: 0,
        fcpCount: 0,
        lcpSum: 0,
        lcpCount: 0,
        ttiSum: 0,
        ttiCount: 0
      });
    }
    return map.get(key);
  };
  for (const row2 of data.timeline ?? []) {
    const path = String(row2["\u9875\u9762\u8DEF\u5F84"] ?? "\u672A\u77E5");
    getOrCreate(path).timelineCount++;
  }
  for (const row2 of data.ttfb ?? []) {
    const path = pagePathOfUrl(row2["\u8BF7\u6C42URL"]);
    const bucket = getOrCreate(path);
    const measured = readMeasuredTtfb(row2["TTFB\u6BEB\u79D2"]);
    if (measured === null) continue;
    bucket.ttfbSum += measured;
    bucket.ttfbCount++;
  }
  for (const row2 of data.fcp ?? []) {
    const path = String(row2["\u7ED8\u5236\u5143\u7D20"] ?? "").split("/").slice(0, 3).join("/") || "\u672A\u77E5";
    const bucket = getOrCreate(path);
    bucket.fcpSum += Number(row2["\u7ED8\u5236\u65F6\u523B"]) || 0;
    bucket.fcpCount++;
  }
  for (const row2 of data.lcp ?? []) {
    const path = String(row2["\u5143\u7D20\u6807\u7B7E"] ?? "").split("/").slice(0, 3).join("/") || "\u672A\u77E5";
    const bucket = getOrCreate(path);
    bucket.lcpSum += Number(row2["\u5448\u73B0\u65F6\u523B"]) || 0;
    bucket.lcpCount++;
  }
  for (const row2 of data.tti ?? []) {
    const path = String(row2["\u5C31\u7EEA\u65F6\u523B"] ?? "").split("/").slice(0, 3).join("/") || "\u672A\u77E5";
    const bucket = getOrCreate(path);
    bucket.ttiSum += Number(row2["\u5C31\u7EEA\u65F6\u523B"]) || 0;
    bucket.ttiCount++;
  }
  const acceptanceByPage = new Map(
    evaluatePageTtfb(data.ttfb ?? [], DEFAULT_TTFB_THRESHOLD).map((item) => [item.pagePath, item])
  );
  return Array.from(map.entries()).map(([path, d]) => {
    const acceptance = acceptanceByPage.get(path);
    const measured = d.ttfbCount > 0;
    return {
      pagePath: path,
      timelineCount: d.timelineCount,
      dnsCount: d.dnsCount,
      tcpCount: d.tcpCount,
      sslCount: d.sslCount,
      ttfbAvg: measured ? Math.round(d.ttfbSum / d.ttfbCount) : null,
      ttfbSampleCount: d.ttfbCount,
      ttfbVerdict: acceptance ? acceptance.verdict : "\u5F85\u6838",
      fcpAvg: d.fcpCount > 0 ? Math.round(d.fcpSum / d.fcpCount) : 0,
      lcpAvg: d.lcpCount > 0 ? Math.round(d.lcpSum / d.lcpCount) : 0,
      ttiAvg: d.ttiCount > 0 ? Math.round(d.ttiSum / d.ttiCount) : 0
    };
  }).sort((a, b) => b.timelineCount - a.timelineCount);
}
function buildPageTtfbAcceptance(threshold = DEFAULT_TTFB_THRESHOLD) {
  const rows = listRows("ttfb");
  const acceptance = evaluatePageTtfb(rows, threshold);
  const evidenceByPage = /* @__PURE__ */ new Map();
  for (const sample of measuredSamplesView(rows)) {
    const list = evidenceByPage.get(sample.pagePath) ?? [];
    list.push(sample);
    evidenceByPage.set(sample.pagePath, list);
  }
  const pagePaths = /* @__PURE__ */ new Set([
    ...acceptance.map((item) => item.pagePath),
    ...(allRows().timeline ?? []).map((row2) => String(row2["\u9875\u9762\u8DEF\u5F84"] ?? "\u672A\u77E5"))
  ]);
  const verdictByPath = new Map(acceptance.map((item) => [item.pagePath, item]));
  return Array.from(pagePaths).map((pagePath) => {
    const hit = verdictByPath.get(pagePath);
    const evidence = evidenceByPage.get(pagePath) ?? [];
    if (hit) {
      return { ...hit, evidence };
    }
    return {
      pagePath,
      sampleCount: 0,
      measured: false,
      avgTtfb: null,
      verdict: "\u5F85\u6838",
      reason: "\u6CA1\u6709\u4EFB\u4F55\u9996\u5B57\u8282\u6837\u672C\uFF0C\u4FDD\u6301\u5F85\u6838\uFF0C\u4E0D\u6298\u7B97\u4E3A0ms",
      evidence: []
    };
  }).sort((a, b) => a.pagePath.localeCompare(b.pagePath));
}
function measuredSamplesView(rows) {
  const out = [];
  for (const row2 of rows) {
    const ttfb = readMeasuredTtfb(row2["TTFB\u6BEB\u79D2"]);
    if (ttfb === null) continue;
    out.push({
      recordNo: String(row2["\u767B\u8BB0\u7F16\u53F7"] ?? ""),
      requestUrl: String(row2["\u8BF7\u6C42URL"] ?? ""),
      pagePath: pagePathOfUrl(row2["\u8BF7\u6C42URL"]),
      ttfb,
      serviceResponse: String(row2["\u670D\u52A1\u54CD\u5E94"] ?? ""),
      batchLabel: String(row2["\u9644\u6CE8"] ?? "") || "\u73B0\u573A\u9996\u5B57\u8282\u8BFB\u6570",
      owner: String(row2["\u8D1F\u8D23\u4EBA"] ?? ""),
      version: String(row2["\u751F\u6548\u7248\u672C"] ?? ""),
      note: String(row2["\u9644\u6CE8"] ?? "")
    });
  }
  return out;
}

// frontend/src/domain/review.ts
var REVIEW_STORAGE_KEY = "load-timeline:release-reviews";

// frontend/src/data/review-seed.ts
var SEED_REVIEWS = [
  {
    id: 1,
    reviewNo: "REV-2026-0001",
    title: "v2.4.1 \u9996\u5B57\u8282\u9A8C\u6536\u53D1\u5E03\u590D\u6838",
    releaseVersion: "v2.4.1",
    threshold: 800,
    status: "\u5F85\u9886\u53D6",
    createdAt: "2026-12-10T09:00:00.000Z",
    batches: [
      {
        batchId: "batch-1",
        label: "\u73B0\u573A\u9996\u5B57\u8282\u8BFB\u6570\xB7\u7B2C\u4E00\u6279",
        source: "\u73B0\u573A\u91C7\u96C6\uFF08\u539F\u6D3E\u53D1\u53E3\u5F84\uFF09",
        collectedAt: "2026-12-10T09:05:00.000Z",
        fillsPreviousGap: false,
        evidence: [
          {
            recordNo: "TTFB-0006",
            requestUrl: "/report",
            pagePath: "/report",
            ttfb: 0,
            serviceResponse: "200",
            owner: "\u738B\u9E4F",
            version: "v2.4.1",
            note: "\u7F13\u5B58\u547D\u4E2D\uFF0C\u771F\u5B9ETTFB\u4E3A0\u6BEB\u79D2\uFF08\u6709\u6548\u6837\u672C\uFF0C\u53C2\u4E0E\u5224\u5B9A\uFF09"
          }
          // 第一批里 /unmeasured 没有任何证据，对应「待核」说明。
        ]
      },
      {
        batchId: "batch-2",
        label: "\u53D1\u5E03\u524D\u8865\u6D4B\xB7\u7B2C\u4E8C\u6279",
        source: "\u53D1\u5E03\u524D\u8865\u6D4B\uFF08\u540C\u9875\u9762\u521A\u521A\u786E\u8BA4\u7684\u6709\u6548\u96F6\u8BFB\u6570\uFF09",
        collectedAt: "2026-12-10T10:30:00.000Z",
        fillsPreviousGap: true,
        evidence: [
          {
            recordNo: "TTFB-0007",
            requestUrl: "/report",
            pagePath: "/report",
            ttfb: 0,
            serviceResponse: "200",
            owner: "\u738B\u9E4F",
            version: "v2.4.1",
            note: "\u8865\u6D4B\u590D\u6838\uFF1A/report \u4ECD\u4E3A\u771F\u5B9E0\u6BEB\u79D2"
          },
          {
            recordNo: "TTFB-0008",
            requestUrl: "/unmeasured",
            pagePath: "/unmeasured",
            ttfb: 0,
            serviceResponse: "200",
            owner: "\u674E\u654F",
            version: "v2.4.1",
            note: "\u65B0\u8865\u9F50\u8BC1\u636E\uFF1A/unmeasured \u9996\u6B21\u6D4B\u5230\uFF0C\u771F\u5B9ETTFB\u4E3A0\u6BEB\u79D2"
          }
        ]
      }
    ],
    selectedBatchId: null,
    adoptedNewEvidence: false,
    pageResults: [],
    conclusion: "",
    claimedAt: null,
    checkedOutAt: null,
    events: [
      {
        at: "2026-12-10T09:00:00.000Z",
        action: "\u521B\u5EFA\u590D\u6838\u5355",
        detail: "\u6309\u539F\u6D3E\u53D1\u53E3\u5F84\u521B\u5EFA\uFF0C\u9996\u6279\u8BFB\u6570\u4E2D /unmeasured \u7F3A\u9996\u5B57\u8282\u6837\u672C\uFF0C\u51C6\u5907\u5F85\u6838\u8BF4\u660E"
      },
      {
        at: "2026-12-10T10:30:00.000Z",
        action: "\u8865\u6D4B\u8BFB\u6570\u5230\u8FBE",
        detail: "\u7B2C\u4E8C\u6279\u8BFB\u6570\u8865\u9F50 /unmeasured \u7684\u6709\u6548\u96F6\u8BFB\u6570\uFF08\u65B0\u8BC1\u636E\uFF0C\u9886\u53D6\u65F6\u53EF\u51B3\u5B9A\u662F\u5426\u91C7\u7528\uFF09"
      }
    ]
  }
];

// frontend/src/data/review-store.ts
function clone2(value) {
  return JSON.parse(JSON.stringify(value));
}
function readStore() {
  const fallback = { reviews: clone2(SEED_REVIEWS) };
  if (typeof window === "undefined" || !window.localStorage) {
    return fallback;
  }
  const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY);
  if (!raw) {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(fallback));
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.reviews)) {
      window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    return parsed;
  } catch {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(fallback));
    return fallback;
  }
}
var cache2 = null;
function allReviews() {
  if (cache2 === null) {
    cache2 = readStore();
  }
  return cache2.reviews;
}
function getReview(id) {
  return allReviews().find((review) => review.id === id);
}
function saveReviews(reviews) {
  const next = { reviews };
  cache2 = next;
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(next));
  }
}
function upsertReview(review) {
  const reviews = allReviews();
  const index = reviews.findIndex((item) => item.id === review.id);
  const next = [...reviews];
  if (index >= 0) {
    next[index] = clone2(review);
  } else {
    next.push(clone2(review));
  }
  saveReviews(next);
}
function resetReviews() {
  const seed = clone2(SEED_REVIEWS);
  saveReviews(seed);
  return seed;
}

// frontend/src/api/review-service.ts
function evaluateBatch(batch, threshold) {
  const byPage = /* @__PURE__ */ new Map();
  for (const evidence of batch.evidence) {
    const list = byPage.get(evidence.pagePath) ?? [];
    list.push(evidence);
    byPage.set(evidence.pagePath, list);
  }
  return Array.from(byPage.entries()).map(([pagePath, evidenceList]) => {
    const values = evidenceList.map((item) => item.ttfb);
    const avg = Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
    const verdict = judgeMeasuredTtfb(avg, threshold);
    return {
      pagePath,
      evidenceRefs: evidenceList.map((item) => item.recordNo),
      sampleCount: values.length,
      avgTtfb: avg,
      verdict,
      reason: verdict === "\u8FBE\u6807" ? `\u6709\u6548\u6837\u672C${values.length}\u6761\uFF0C\u5747\u503C${avg}ms\uFF08\u542B\u771F\u5B9E0\u6BEB\u79D2\u6837\u672C\uFF09\uFF0C\u4E0D\u9AD8\u4E8E\u9608\u503C${threshold}ms\uFF0C\u5224\u5B9A\u8FBE\u6807` : `\u6709\u6548\u6837\u672C${values.length}\u6761\uFF0C\u5747\u503C${avg}ms\uFF0C\u9AD8\u4E8E\u9608\u503C${threshold}ms\uFF0C\u5224\u5B9A\u672A\u8FBE\u6807`,
      usedNewEvidence: batch.fillsPreviousGap
    };
  }).sort((a, b) => a.pagePath.localeCompare(b.pagePath));
}
function pendingPagesWithoutEvidence(review, batch) {
  const covered = new Set(batch.evidence.map((item) => item.pagePath));
  const allCovered = /* @__PURE__ */ new Set();
  for (const item of review.batches) {
    for (const evidence of item.evidence) allCovered.add(evidence.pagePath);
  }
  return Array.from(allCovered).filter((pagePath) => !covered.has(pagePath)).sort((a, b) => a.localeCompare(b)).map((pagePath) => ({
    pagePath,
    evidenceRefs: [],
    sampleCount: 0,
    avgTtfb: null,
    verdict: "\u5F85\u6838",
    reason: "\u672C\u6279\u6B21\u6CA1\u6709\u8BE5\u9875\u9762\u7684\u4EFB\u4F55\u9996\u5B57\u8282\u6837\u672C\uFF0C\u6CBF\u7528\u539F\u6D3E\u53D1\u53E3\u5F84\u4FDD\u6301\u5F85\u6838\uFF0C\u4E0D\u6298\u7B97\u4E3A0ms",
    usedNewEvidence: false
  }));
}
function buildConclusion(review, batch, mode, results) {
  const lines = [];
  lines.push(`\u3010\u53D1\u5E03\u590D\u6838\u610F\u89C1\u3011${review.reviewNo}\uFF5C${review.title}`);
  lines.push(`\u53D1\u5E03\u7248\u672C\uFF1A${review.releaseVersion}\u3000\u9608\u503C\uFF1ATTFB <= ${review.threshold}ms`);
  lines.push(`\u9886\u53D6\u6279\u6B21\uFF1A${batch.label}\uFF08\u6765\u6E90\uFF1A${batch.source}\uFF09`);
  if (mode === "adopt-new") {
    lines.push("\u8BC1\u636E\u91C7\u7528\uFF1A\u5DF2\u91C7\u7528\u672C\u6279\u6B21\u65B0\u8865\u9F50\u7684\u6709\u6548\u96F6\u8BFB\u6570\u4F5C\u4E3A\u672C\u6B21\u7ED3\u8BBA\u7684\u786E\u5207\u65B0\u6765\u6E90\u3002");
  } else {
    lines.push("\u8BC1\u636E\u91C7\u7528\uFF1A\u6CBF\u7528\u539F\u6D3E\u53D1\u53E3\u5F84\u7684\u8BFB\u6570\u7ED3\u679C\uFF0C\u672A\u91C7\u7528\u540E\u7EED\u8865\u6D4B\u7684\u65B0\u8BC1\u636E\u3002");
  }
  lines.push("\u9010\u9875\u7ED3\u8BBA\uFF1A");
  for (const result of results) {
    const value = result.avgTtfb === null ? "\u672A\u6D4B\uFF08\u65E0\u6837\u672C\uFF09" : `${result.avgTtfb}ms`;
    const evidence = result.evidenceRefs.length ? result.evidenceRefs.join("\u3001") : "\u65E0\u8BC1\u636E";
    lines.push(`- ${result.pagePath}\uFF1A${result.verdict}\uFF5CTTFB=${value}\uFF5C\u6837\u672C${result.sampleCount}\u6761\uFF5C\u8BC1\u636E[${evidence}]`);
  }
  const pending = results.filter((item) => item.verdict === "\u5F85\u6838").map((item) => item.pagePath);
  lines.push(pending.length ? `\u5F85\u6838\u9875\u9762\uFF1A${pending.join("\u3001")}\uFF08\u8865\u9F50\u6D4B\u91CF\u540E\u518D\u590D\u6838\uFF09` : "\u5F85\u6838\u9875\u9762\uFF1A\u65E0");
  lines.push(`\u7B7E\u51FA\u65F6\u95F4\uFF1A${(/* @__PURE__ */ new Date()).toISOString()}`);
  return lines.join("\n");
}
function claimAndCheckout(reviewId, mode) {
  const review = getReview(reviewId);
  if (!review) {
    return { ok: false, message: `\u6CA1\u6709\u627E\u5230\u7F16\u53F7\u4E3A ${reviewId} \u7684\u53D1\u5E03\u590D\u6838\u5355` };
  }
  if (review.status !== "\u5F85\u9886\u53D6") {
    return { ok: false, message: `\u590D\u6838\u5355 ${review.reviewNo} \u5DF2\u7B7E\u51FA\uFF0C\u4E0D\u80FD\u91CD\u590D\u9886\u53D6` };
  }
  let batch = review.batches.find((item) => item.batchId === review.selectedBatchId);
  if (mode === "adopt-new") {
    batch = review.batches.find((item) => item.fillsPreviousGap);
    if (!batch) {
      return { ok: false, message: "\u6CA1\u6709\u53EF\u91C7\u7528\u7684\u65B0\u8865\u9F50\u8BC1\u636E\uFF0C\u65E0\u6CD5\u6309\u65B0\u6765\u6E90\u51FA\u7ED3\u8BBA" };
    }
  }
  if (!batch) {
    batch = review.batches[0];
  }
  if (!batch) {
    return { ok: false, message: "\u590D\u6838\u5355\u6CA1\u6709\u4EFB\u4F55\u8BFB\u6570\u6279\u6B21\uFF0C\u65E0\u6CD5\u9886\u53D6" };
  }
  const measured = evaluateBatch(batch, review.threshold);
  const pending = pendingPagesWithoutEvidence(review, batch);
  const pageResults = [...measured, ...pending].sort((a, b) => a.pagePath.localeCompare(b.pagePath));
  const adoptedNewEvidence = mode === "adopt-new" && batch.fillsPreviousGap;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const conclusion = buildConclusion(review, batch, mode, pageResults);
  const next = {
    ...review,
    status: "\u5DF2\u7B7E\u51FA",
    selectedBatchId: batch.batchId,
    adoptedNewEvidence,
    // 深拷贝快照：签出后证据与结论脱离业务页当前数据，复查时只读这份快照。
    pageResults: JSON.parse(JSON.stringify(pageResults)),
    conclusion,
    claimedAt: now,
    checkedOutAt: now,
    events: [
      ...review.events,
      {
        at: now,
        action: mode === "adopt-new" ? "\u9886\u53D6\u5E76\u7B7E\u51FA\uFF08\u91C7\u7528\u65B0\u8865\u9F50\u8BC1\u636E\uFF09" : "\u9886\u53D6\u5E76\u7B7E\u51FA\uFF08\u6CBF\u7528\u539F\u7ED3\u679C\uFF09",
        detail: mode === "adopt-new" ? `\u91C7\u7528\u300C${batch.label}\u300D\u7684\u6709\u6548\u96F6\u8BFB\u6570\uFF0C\u65B0\u8BC1\u636E\u6765\u6E90\uFF1A${batch.source}` : `\u6309\u539F\u6D3E\u53D1\u53E3\u5F84\u4EA4\u4ED8\uFF0C\u4F7F\u7528\u300C${batch.label}\u300D\uFF0C/unmeasured \u7EF4\u6301\u5F85\u6838\u8BF4\u660E`
      }
    ]
  };
  upsertReview(next);
  return {
    ok: true,
    message: mode === "adopt-new" ? `\u590D\u6838\u5355 ${review.reviewNo} \u5DF2\u91C7\u7528\u65B0\u8865\u9F50\u8BC1\u636E\u7B7E\u51FA` : `\u590D\u6838\u5355 ${review.reviewNo} \u5DF2\u6309\u539F\u7ED3\u679C\u7B7E\u51FA\uFF0C\u5F85\u6838\u8BF4\u660E\u4FDD\u6301\u4E0D\u53D8`,
    review: next
  };
}
function listReleaseReviews() {
  return allReviews().sort((a, b) => b.id - a.id);
}
function resetReleaseReviews() {
  return resetReviews();
}
function evidenceForSignedReview(review, recordNo) {
  if (review.status !== "\u5DF2\u7B7E\u51FA" || !review.selectedBatchId) return void 0;
  const batch = review.batches.find((item) => item.batchId === review.selectedBatchId);
  return batch?.evidence.find((item) => item.recordNo === recordNo);
}

// verify/review.test.ts
function row(partial) {
  return {
    status: "\u8349\u7A3F",
    pending: true,
    abnormal: false,
    "TTFB\u6BEB\u79D2": "",
    "\u670D\u52A1\u54CD\u5E94": "200",
    "\u767B\u8BB0\u7F16\u53F7": `T-${partial.id}`,
    "\u8D1F\u8D23\u4EBA": "\u6D4B\u8BD5",
    "\u751F\u6548\u7248\u672C": "v1",
    "\u9644\u6CE8": "",
    ...partial
  };
}
test("readMeasuredTtfb: \u771F\u5B9E0\u662F\u6709\u6548\u6837\u672C\uFF0C\u7A7A\u503C/\u7F3A\u5B57\u6BB5\u662F\u672A\u6D4B(null)", () => {
  assert.equal(readMeasuredTtfb("0"), 0);
  assert.equal(readMeasuredTtfb(0), 0);
  assert.equal(readMeasuredTtfb("120"), 120);
  assert.equal(readMeasuredTtfb(""), null);
  assert.equal(readMeasuredTtfb(void 0), null);
  assert.equal(readMeasuredTtfb(null), null);
  assert.equal(readMeasuredTtfb("abc"), null);
  assert.equal(readMeasuredTtfb("-1"), null);
  const measuredZero = row({ id: 1, "\u8BF7\u6C42URL": "/report", "TTFB\u6BEB\u79D2": "0" });
  const unmeasured = row({ id: 2, "\u8BF7\u6C42URL": "/unmeasured", "TTFB\u6BEB\u79D2": "" });
  assert.equal(hasMeasuredTtfb(measuredZero), true);
  assert.equal(hasMeasuredTtfb(unmeasured), false);
});
test("pagePathOfUrl: /report \u4E0E /unmeasured \u5404\u81EA\u5F52\u6876\uFF0C\u4E0D\u6DF7\u9875", () => {
  assert.equal(pagePathOfUrl("/report"), "/report");
  assert.equal(pagePathOfUrl("/report?x=1"), "/report");
  assert.equal(pagePathOfUrl("https://example.com/unmeasured"), "/unmeasured");
  assert.equal(pagePathOfUrl(""), "\u672A\u77E5");
});
test("calculateStats: \u672A\u6D4B\u8BB0\u5F55\u4E0D\u8FDB\u6570\u503C\u7EDF\u8BA1\uFF0C\u771F\u5B9E0\u4ECD\u53C2\u4E0E\u4E14\u8BA1\u5165\u5FEB\u901F\u8BF7\u6C42", () => {
  const rows = [
    row({ id: 1, "\u8BF7\u6C42URL": "/report", "TTFB\u6BEB\u79D2": "0" }),
    row({ id: 2, "\u8BF7\u6C42URL": "/report", "TTFB\u6BEB\u79D2": "0" }),
    row({ id: 3, "\u8BF7\u6C42URL": "/unmeasured", "TTFB\u6BEB\u79D2": "" }),
    row({ id: 4, "\u8BF7\u6C42URL": "/api/x", "TTFB\u6BEB\u79D2": "1200" })
  ];
  const stats = calculateStats(rows);
  assert.equal(stats.totalRequests, 4);
  assert.equal(stats.measuredRequests, 3);
  assert.equal(stats.unmeasuredRequests, 1);
  assert.equal(stats.avgTtfb, 400);
  assert.equal(stats.medianTtfb, 0);
  assert.equal(stats.fastRequests, 2);
  assert.equal(stats.slowRequests, 1);
});
test("\u9608\u503C\u5224\u5B9A: \u771F\u5B9E\u6D4B\u4E3A0\u7684\u6837\u672C\u6709\u8D44\u683C\u53C2\u52A0\u5224\u5B9A\u4E14\u8FBE\u6807\uFF1B\u672A\u6D4B\u4E0D\u7ED9\u7ED3\u8BBA", () => {
  assert.equal(judgeMeasuredTtfb(0, 800), "\u8FBE\u6807");
  assert.equal(judgeMeasuredTtfb(800, 800), "\u8FBE\u6807");
  assert.equal(judgeMeasuredTtfb(801, 800), "\u672A\u8FBE\u6807");
  const rows = [
    row({ id: 1, "\u8BF7\u6C42URL": "/report", "TTFB\u6BEB\u79D2": "0" }),
    row({ id: 2, "\u8BF7\u6C42URL": "/unmeasured", "TTFB\u6BEB\u79D2": "" })
  ];
  const acceptance = evaluatePageTtfb(rows, 800);
  const byPath = new Map(acceptance.map((a) => [a.pagePath, a]));
  assert.equal(byPath.get("/report")?.verdict, "\u8FBE\u6807");
  assert.equal(byPath.get("/report")?.avgTtfb, 0);
  assert.equal(byPath.get("/report")?.sampleCount, 1);
  assert.equal(byPath.has("/unmeasured"), false);
});
test("getUrlDistribution: \u65E0\u6D4B\u91CFURL\u7684\u5747\u503C\u4E3Anull\u800C\u4E0D\u662F0", () => {
  const rows = [
    row({ id: 1, "\u8BF7\u6C42URL": "/unmeasured", "TTFB\u6BEB\u79D2": "" }),
    row({ id: 2, "\u8BF7\u6C42URL": "/report", "TTFB\u6BEB\u79D2": "0" })
  ];
  const dist = getUrlDistribution(rows);
  const byUrl = new Map(dist.map((d) => [d.url, d]));
  assert.equal(byUrl.get("/unmeasured")?.avgTtfb, null);
  assert.equal(byUrl.get("/unmeasured")?.measuredCount, 0);
  assert.equal(byUrl.get("/report")?.avgTtfb, 0);
  assert.equal(byUrl.get("/report")?.measuredCount, 1);
});
test("\u805A\u5408(seed): /report \u663E\u793A\u771F\u5B9E0ms\u4E14\u8FBE\u6807\uFF0C/unmeasured \u65E0\u6837\u672C\u663E\u793A\u672A\u6D4B\xB7\u5F85\u6838", () => {
  resetModule("ttfb");
  resetModule("timeline");
  const agg = aggregateByPagePath();
  const byPath = new Map(agg.map((a) => [a.pagePath, a]));
  const report = byPath.get("/report");
  assert.ok(report, "\u805A\u5408\u4E2D\u5E94\u6709 /report");
  assert.equal(report.ttfbAvg, 0);
  assert.equal(report.ttfbSampleCount, 1);
  assert.equal(report.ttfbVerdict, "\u8FBE\u6807");
  const unmeasured = byPath.get("/unmeasured");
  assert.ok(unmeasured, "\u805A\u5408\u4E2D\u5E94\u6709 /unmeasured\uFF08\u6765\u81EA\u52A0\u8F7D\u5E8F\u5217\u9875\u9762\uFF09");
  assert.equal(unmeasured.ttfbAvg, null);
  assert.equal(unmeasured.ttfbSampleCount, 0);
  assert.equal(unmeasured.ttfbVerdict, "\u5F85\u6838");
});
test("\u9A8C\u6536\u8BC1\u636E\u89C6\u56FE: /report \u5E26\u6709\u6548\u96F6\u8BC1\u636E\uFF0C/unmeasured \u7A7A\u8BC1\u636E\u5F85\u6838", () => {
  resetModule("ttfb");
  resetModule("timeline");
  const acceptance = buildPageTtfbAcceptance();
  const byPath = new Map(acceptance.map((a) => [a.pagePath, a]));
  const report = byPath.get("/report");
  assert.equal(report.verdict, "\u8FBE\u6807");
  assert.equal(report.avgTtfb, 0);
  assert.equal(report.evidence.length, 1);
  assert.equal(report.evidence[0].ttfb, 0);
  assert.equal(report.evidence[0].recordNo, "TTFB-0006");
  const unmeasured = byPath.get("/unmeasured");
  assert.equal(unmeasured.verdict, "\u5F85\u6838");
  assert.equal(unmeasured.avgTtfb, null);
  assert.equal(unmeasured.evidence.length, 0);
});
test("\u53D1\u5E03\u590D\u6838-\u539F\u7ED3\u679C: /unmeasured \u7EF4\u6301\u5F85\u6838\uFF0C\u91C7\u7528\u65B0\u8BC1\u636E\u6807\u8BB0\u4E3A\u5426", () => {
  resetReleaseReviews();
  const before = listReleaseReviews();
  assert.equal(before.length, 1);
  assert.equal(before[0].status, "\u5F85\u9886\u53D6");
  assert.equal(before[0].batches.length, 2);
  const outcome = claimAndCheckout(1, "keep-original");
  assert.equal(outcome.ok, true);
  const review = listReleaseReviews()[0];
  assert.equal(review.status, "\u5DF2\u7B7E\u51FA");
  assert.equal(review.adoptedNewEvidence, false);
  assert.equal(review.selectedBatchId, "batch-1");
  const byPath = new Map(review.pageResults.map((r) => [r.pagePath, r]));
  const report = byPath.get("/report");
  assert.equal(report.verdict, "\u8FBE\u6807");
  assert.equal(report.avgTtfb, 0);
  assert.deepEqual(report.evidenceRefs, ["TTFB-0006"]);
  const unmeasured = byPath.get("/unmeasured");
  assert.equal(unmeasured.verdict, "\u5F85\u6838");
  assert.equal(unmeasured.avgTtfb, null);
  assert.equal(unmeasured.sampleCount, 0);
  assert.deepEqual(unmeasured.evidenceRefs, []);
  const again = claimAndCheckout(1, "adopt-new");
  assert.equal(again.ok, false);
});
test("\u53D1\u5E03\u590D\u6838-\u65B0\u8BC1\u636E: \u91C7\u7528\u8865\u6D4B\u96F6\u8BFB\u6570\uFF0C/unmeasured \u53D8\u4E3A\u6709\u786E\u5207\u6765\u6E90\u7684\u8FBE\u6807\u7ED3\u8BBA", () => {
  resetReleaseReviews();
  const outcome = claimAndCheckout(1, "adopt-new");
  assert.equal(outcome.ok, true);
  const review = listReleaseReviews()[0];
  assert.equal(review.status, "\u5DF2\u7B7E\u51FA");
  assert.equal(review.adoptedNewEvidence, true);
  assert.equal(review.selectedBatchId, "batch-2");
  const byPath = new Map(review.pageResults.map((r) => [r.pagePath, r]));
  const unmeasured = byPath.get("/unmeasured");
  assert.equal(unmeasured.verdict, "\u8FBE\u6807");
  assert.equal(unmeasured.avgTtfb, 0);
  assert.equal(unmeasured.sampleCount, 1);
  assert.equal(unmeasured.usedNewEvidence, true);
  assert.deepEqual(unmeasured.evidenceRefs, ["TTFB-0008"]);
  assert.match(review.conclusion, /已采用本批次新补齐的有效零读数/);
  const evidence = evidenceForSignedReview(review, "TTFB-0008");
  assert.ok(evidence);
  assert.equal(evidence.ttfb, 0);
  assert.equal(evidence.pagePath, "/unmeasured");
});
test("\u7B7E\u51FA\u540E\u6539\u4E1A\u52A1\u9875\u6570\u636E\uFF0C\u65E7\u610F\u89C1\u8BC1\u636E\u5FEB\u7167\u4E0D\u53D8\uFF08\u79BB\u7EBF\u590D\u67E5\u4E0D\u4E8C\u6B21\u8BBF\u95EE\uFF09", () => {
  resetReleaseReviews();
  claimAndCheckout(1, "adopt-new");
  const review = listReleaseReviews()[0];
  const snapshotBefore = JSON.stringify(review.pageResults);
  const evidenceBefore = JSON.stringify(
    review.batches.find((b) => b.batchId === review.selectedBatchId).evidence
  );
  resetModule("ttfb");
  const reviewAfter = listReleaseReviews()[0];
  assert.equal(JSON.stringify(reviewAfter.pageResults), snapshotBefore);
  const evidenceAfter = JSON.stringify(
    reviewAfter.batches.find((b) => b.batchId === reviewAfter.selectedBatchId).evidence
  );
  assert.equal(evidenceAfter, evidenceBefore);
  const ev = evidenceForSignedReview(reviewAfter, "TTFB-0008");
  assert.ok(ev);
  assert.equal(ev.requestUrl, "/unmeasured");
  assert.equal(ev.ttfb, 0);
});
test("\u4E24\u9875\u4E1A\u52A1\u62A5\u544A\u5BF9\u4E0D\u4E0A\u65F6\u53EF\u5206\u522B\u6309\u771F\u5B9E\u8BF7\u6C42\u6838\u5BF9\u5404\u81EA\u8BC1\u636E", () => {
  resetReleaseReviews();
  claimAndCheckout(1, "keep-original");
  const review = listReleaseReviews()[0];
  const reportEvidence = evidenceForSignedReview(review, "TTFB-0006");
  assert.equal(reportEvidence?.requestUrl, "/report");
  assert.equal(reportEvidence?.ttfb, 0);
  assert.equal(evidenceForSignedReview(review, "TTFB-0008"), void 0);
  resetReleaseReviews();
  claimAndCheckout(1, "adopt-new");
  const reviewNew = listReleaseReviews()[0];
  assert.ok(evidenceForSignedReview(reviewNew, "TTFB-0008"));
  assert.equal(evidenceForSignedReview(reviewNew, "TTFB-0008")?.pagePath, "/unmeasured");
});
