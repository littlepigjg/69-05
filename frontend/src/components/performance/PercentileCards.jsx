import React from 'react'
import { formatMs, getResponseTimeLevel, getResponseTimeColor } from '../../lib/utils'

function PercentileCard({ label, value, description, highlight = false, baseline = 0 }) {
  const level = baseline > 0 && value > baseline
    ? 'danger'
    : getResponseTimeLevel(value)
  const color = getResponseTimeColor(level)
  const exceed = baseline > 0 && value > baseline

  return (
    <div style={{
      background: (highlight || exceed) ? `${color}11` : '#f9fafb',
      border: (highlight || exceed) ? `1px solid ${color}44` : '1px solid transparent',
      padding: 14,
      borderRadius: 10,
      position: 'relative'
    }}>
      {exceed && (
        <div style={{
          position: 'absolute',
          top: 6,
          right: 6,
          fontSize: 10,
          color: '#dc2626',
          background: '#fef2f2',
          padding: '2px 6px',
          borderRadius: 4,
          fontWeight: 600
        }}>
          ⚠️ 超限
        </div>
      )}
      <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4, paddingRight: exceed ? 42 : 0 }}>
        {label}
      </div>
      <div style={{
        fontSize: 22,
        fontWeight: 700,
        color: (highlight || exceed) ? color : '#1f2937'
      }}>
        {formatMs(value)}
      </div>
      {description && (
        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{description}</div>
      )}
    </div>
  )
}

export function PercentileCards({ percentiles, baseline = 0 }) {
  const hasData = percentiles && percentiles.count > 0
  if (!hasData) return null

  return (
    <div>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: 12,
        marginBottom: 12
      }}>
        <PercentileCard label="P50 (中位数)" value={percentiles.p50} description="50% 请求快于此值" baseline={baseline} />
        <PercentileCard label="P90" value={percentiles.p90} description="90% 请求快于此值" baseline={baseline} />
        <PercentileCard label="P95" value={percentiles.p95} description="95% 请求快于此值" highlight baseline={baseline} />
        <PercentileCard label="P99" value={percentiles.p99} description="99% 请求快于此值" highlight baseline={baseline} />
        <PercentileCard label="最小值" value={percentiles.min} baseline={baseline} />
        <PercentileCard label="最大值" value={percentiles.max} highlight baseline={baseline} />
      </div>
      {baseline > 0 && (
        <div style={{
          fontSize: 12,
          color: '#6b7280',
          background: '#eff6ff',
          padding: '6px 10px',
          borderRadius: 6,
          display: 'inline-block'
        }}>
          📏 对比基线: <b style={{ color: '#1d4ed8' }}>{formatMs(baseline)}</b>
          {' '}· 超出基线的指标已标红高亮
        </div>
      )}
    </div>
  )
}

export default PercentileCards
