export function classNames(...args) {
  return args.filter(Boolean).join(' ')
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '从未'
  const diff = Date.now() - new Date(isoString).getTime()
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return `${sec}秒前`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}分钟前`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}小时前`
  const day = Math.floor(hr / 24)
  return `${day}天前`
}

export function formatDurationMinutes(totalMinutes) {
  if (totalMinutes < 60) return `${totalMinutes}分钟`
  if (totalMinutes < 1440) return `${Math.round(totalMinutes / 60)}小时`
  return `${Math.round(totalMinutes / 1440)}天`
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

export function debounce(fn, delayMs) {
  let timer = null
  return function (...args) {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => fn.apply(this, args), delayMs)
  }
}

export function safeJsonParse(str, fallback = null) {
  try {
    return JSON.parse(str)
  } catch (e) {
    return fallback
  }
}

export function getStatusMeta(status) {
  const map = {
    up: { bg: '#d1fae5', text: '#065f46', dot: '#10b981', label: '正常运行' },
    down: { bg: '#fee2e2', text: '#991b1b', dot: '#ef4444', label: '服务故障' },
    maintenance: { bg: '#fef3c7', text: '#92400e', dot: '#f59e0b', label: '维护中' },
    unknown: { bg: '#f3f4f6', text: '#4b5563', dot: '#9ca3af', label: '未知' }
  }
  return map[status] || map.unknown
}

export function calcPercentile(sortedValues, percentile) {
  if (!sortedValues || sortedValues.length === 0) return 0
  const index = (percentile / 100) * (sortedValues.length - 1)
  const lower = Math.floor(index)
  const upper = Math.ceil(index)
  if (lower === upper) return sortedValues[lower]
  const weight = index - lower
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight
}

export function calcPercentiles(values) {
  if (!values || values.length === 0) {
    return { p50: 0, p90: 0, p95: 0, p99: 0, min: 0, max: 0, avg: 0, count: 0 }
  }
  const sorted = [...values].sort((a, b) => a - b)
  const sum = sorted.reduce((a, b) => a + b, 0)
  return {
    p50: Math.round(calcPercentile(sorted, 50)),
    p90: Math.round(calcPercentile(sorted, 90)),
    p95: Math.round(calcPercentile(sorted, 95)),
    p99: Math.round(calcPercentile(sorted, 99)),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    avg: Math.round(sum / sorted.length),
    count: sorted.length
  }
}

export function getResponseTimeLevel(ms, thresholds = { warn: 500, danger: 1000 }) {
  if (!ms || ms <= 0) return 'none'
  if (ms >= thresholds.danger) return 'danger'
  if (ms >= thresholds.warn) return 'warn'
  return 'good'
}

export function getResponseTimeColor(level) {
  const map = {
    good: '#10b981',
    warn: '#f59e0b',
    danger: '#ef4444',
    none: '#9ca3af'
  }
  return map[level] || map.none
}

export function formatMs(ms) {
  if (!ms && ms !== 0) return '-'
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`
  return `${Math.round(ms)}ms`
}

export function hasEnoughData(data, minPoints = 5) {
  if (!data) return false
  if (Array.isArray(data)) {
    const valid = data.filter(d => d && (d.checks > 0 || d.count > 0))
    return valid.length >= minPoints
  }
  return !!data && (data.rawDataPoints > minPoints || data.count > minPoints)
}

export const PERCENTILE_KEYS = Object.freeze(['avgResponseTime', 'p50', 'p90', 'p95', 'p99'])

export const PERCENTILE_META = Object.freeze({
  avgResponseTime: { label: '平均响应', shortLabel: '平均', color: '#3b82f6', unit: 'ms', weight: 1 },
  p50: { label: 'P50', shortLabel: 'P50', color: '#10b981', unit: 'ms', weight: 2 },
  p90: { label: 'P90', shortLabel: 'P90', color: '#0ea5e9', unit: 'ms', weight: 3 },
  p95: { label: 'P95', shortLabel: 'P95', color: '#f59e0b', unit: 'ms', weight: 4 },
  p99: { label: 'P99', shortLabel: 'P99', color: '#ef4444', unit: 'ms', weight: 5 }
})

export function isExceedBaseline(value, baseline) {
  if (baseline == null || baseline <= 0) return false
  if (value == null || value <= 0) return false
  return value > baseline
}

export function checkAllExceed(trendData, baseline, keys = PERCENTILE_KEYS) {
  const result = {}
  for (const key of keys) {
    const meta = PERCENTILE_META[key]
    if (!meta) continue
    const points = trendData.filter(d => isExceedBaseline(d[key], baseline))
    result[key] = {
      key,
      meta,
      count: points.length,
      hasExceed: points.length > 0,
      points
    }
  }
  return result
}

export function buildExceedPointStyles(trendData, baseline, key) {
  const meta = PERCENTILE_META[key] || { color: '#ef4444' }
  return trendData.map(d => {
    const val = d[key] || 0
    const exceed = isExceedBaseline(val, baseline)
    const baseRadius = meta.weight || 3
    return {
      pointRadius: exceed ? baseRadius + 2 : 0,
      pointBackgroundColor: exceed ? '#ef4444' : meta.color,
      pointBorderColor: exceed ? '#ffffff' : meta.color,
      pointBorderWidth: exceed ? 2 : 0,
      pointHoverRadius: exceed ? baseRadius + 4 : 3,
      exceed
    }
  })
}

export function getExceedSummary(exceedInfo) {
  if (!exceedInfo) return null
  const items = Object.values(exceedInfo).filter(x => x.hasExceed)
  if (items.length === 0) return null
  return items
    .sort((a, b) => (b.meta.weight || 0) - (a.meta.weight || 0))
    .map(x => `${x.meta.shortLabel} ${x.count}次`)
}
