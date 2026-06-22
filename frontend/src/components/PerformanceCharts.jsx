import React, { useState } from 'react'
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, Title, Tooltip, Legend, Filler, BarElement
} from 'chart.js'
import { Line, Bar } from 'react-chartjs-2'
import { getResponseTimeLevel, getResponseTimeColor, formatMs, hasEnoughData } from '../lib/utils'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler, BarElement)

export function EmptyDataState({ title = '暂无足够数据', message = '检测数据不足，暂时无法生成完整的性能分析图表' }) {
  return (
    <div style={{
      background: '#f9fafb',
      borderRadius: 12,
      padding: '40px 24px',
      textAlign: 'center',
      border: '1px dashed #d1d5db'
    }}>
      <div style={{ fontSize: 48, marginBottom: 12, opacity: 0.5 }}>📊</div>
      <div style={{ fontSize: 16, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
        {title}
      </div>
      <div style={{ fontSize: 13, color: '#6b7280' }}>
        {message}
      </div>
    </div>
  )
}

export function PercentileCard({ label, value, description, highlight = false }) {
  const level = getResponseTimeLevel(value)
  const color = getResponseTimeColor(level)
  return (
    <div style={{
      background: highlight ? `${color}11` : '#f9fafb',
      border: highlight ? `1px solid ${color}44` : '1px solid transparent',
      padding: 14,
      borderRadius: 10
    }}>
      <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 4 }}>{label}</div>
      <div style={{
        fontSize: 22,
        fontWeight: 700,
        color: highlight ? color : '#1f2937'
      }}>
        {formatMs(value)}
      </div>
      {description && (
        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{description}</div>
      )}
    </div>
  )
}

export function PercentileCards({ percentiles }) {
  const hasData = percentiles && percentiles.count > 0
  if (!hasData) return null

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
      gap: 12,
      marginBottom: 20
    }}>
      <PercentileCard label="P50 (中位数)" value={percentiles.p50} description="50% 请求快于此值" />
      <PercentileCard label="P90" value={percentiles.p90} description="90% 请求快于此值" />
      <PercentileCard label="P95" value={percentiles.p95} description="95% 请求快于此值" highlight />
      <PercentileCard label="P99" value={percentiles.p99} description="99% 请求快于此值" highlight />
      <PercentileCard label="最小值" value={percentiles.min} />
      <PercentileCard label="最大值" value={percentiles.max} highlight />
    </div>
  )
}

export function ResponseTimeHistogram({ histogram, baseline, height = 280 }) {
  const [thresholds, setThresholds] = useState({ warn: 500, danger: 1000 })

  if (!histogram || !histogram.buckets || histogram.buckets.length === 0 || histogram.total === 0) {
    return <EmptyDataState title="暂无直方图数据" message="响应时间数据不足，无法绘制分布图" />
  }

  const bucketColors = histogram.buckets.map(b => {
    const mid = (b.start + b.end) / 2
    return getResponseTimeColor(getResponseTimeLevel(mid, thresholds))
  })

  const barData = {
    labels: histogram.buckets.map(b => b.label),
    datasets: [{
      label: '请求数量',
      data: histogram.buckets.map(b => b.count),
      backgroundColor: bucketColors,
      borderWidth: 0,
      borderRadius: 4,
      barPercentage: 0.9
    }]
  }

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items) => {
            const idx = items[0]?.dataIndex
            const b = histogram.buckets[idx]
            return b ? `响应区间: ${b.label}` : ''
          },
          label: (ctx) => `请求数: ${ctx.raw}`
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          maxRotation: 45,
          minRotation: 0,
          font: { size: 10 },
          maxTicksLimit: 10
        },
        title: { display: true, text: '响应时间区间', font: { size: 11 } }
      },
      y: {
        beginAtZero: true,
        title: { display: true, text: '请求数量', font: { size: 11 } },
        ticks: { precision: 0 }
      }
    }
  }

  const plugins = []
  if (baseline && baseline > 0) {
    plugins.push({
      id: 'baselineLine',
      afterDraw: (chart) => {
        const { ctx, chartArea: { left, right, top, bottom }, scales: { x, y } } = chart
        if (!x || !y) return
        let xPos = null
        for (let i = 0; i < histogram.buckets.length; i++) {
          const b = histogram.buckets[i]
          if (baseline >= b.start && baseline <= b.end) {
            xPos = x.getPixelForValue(i)
            break
          }
        }
        if (xPos == null && histogram.buckets.length > 0) {
          const last = histogram.buckets[histogram.buckets.length - 1]
          if (baseline > last.end) xPos = right
          if (baseline < histogram.buckets[0].start) xPos = left
        }
        if (xPos != null) {
          ctx.save()
          ctx.beginPath()
          ctx.moveTo(xPos, top)
          ctx.lineTo(xPos, bottom)
          ctx.strokeStyle = '#6366f1'
          ctx.lineWidth = 2
          ctx.setLineDash([6, 4])
          ctx.stroke()
          ctx.fillStyle = '#6366f1'
          ctx.font = 'bold 11px sans-serif'
          ctx.fillText(`基线: ${formatMs(baseline)}`, xPos + 4, top + 14)
          ctx.restore()
        }
      }
    })
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937' }}>响应时间分布直方图</div>
        <div style={{ display: 'flex', gap: 16, fontSize: 12 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 10, height: 10, background: '#10b981', borderRadius: 2 }} />
            正常 ({'<'} {formatMs(thresholds.warn)})
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 10, height: 10, background: '#f59e0b', borderRadius: 2 }} />
            警告 ({formatMs(thresholds.warn)}-{formatMs(thresholds.danger)})
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 10, height: 10, background: '#ef4444', borderRadius: 2 }} />
            危险 ({'>'} {formatMs(thresholds.danger)})
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12, alignItems: 'center' }}>
        <label style={{ fontSize: 12, color: '#6b7280' }}>阈值调整:</label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 12 }}>警告</span>
          <input
            type="number"
            value={thresholds.warn}
            min={10}
            onChange={(e) => setThresholds(t => ({ ...t, warn: parseInt(e.target.value) || 0 }))}
            style={{ width: 70, padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}
          />
          <span style={{ fontSize: 12 }}>ms</span>
          <span style={{ fontSize: 12, marginLeft: 8 }}>危险</span>
          <input
            type="number"
            value={thresholds.danger}
            min={10}
            onChange={(e) => setThresholds(t => ({ ...t, danger: parseInt(e.target.value) || 0 }))}
            style={{ width: 70, padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}
          />
          <span style={{ fontSize: 12 }}>ms</span>
        </div>
      </div>
      <div style={{ height }}>
        <Bar data={barData} options={{ ...barOptions, plugins }} />
      </div>
    </div>
  )
}

export function PerformanceTrendChart({ serviceId, hours = 24, baseline = 0, height = 300 }) {
  const [trend, setTrend] = useState({ data: [] })

  React.useEffect(() => {
    let cancelled = false
    fetch(`/api/services/${serviceId}/trend-detailed?hours=${hours}`)
      .then(r => r.json())
      .then(d => {
        if (!cancelled) setTrend(d || { data: [] })
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [serviceId, hours])

  if (!hasEnoughData(trend.data, 3)) {
    return <EmptyDataState title="暂无趋势数据" message="检测数据不足，无法绘制趋势图，请稍后再试" />
  }

  const exceedBaseline = (val) => baseline > 0 && val > baseline

  const rtPointColors = trend.data.map(d =>
    exceedBaseline(d.avgResponseTime) ? '#ef4444' : '#10b981'
  )

  const rtPointRadii = trend.data.map(d =>
    exceedBaseline(d.avgResponseTime) ? 5 : 0
  )

  const lineData = {
    labels: trend.data.map(d => d.timestamp),
    datasets: [
      {
        label: '可用率 (%)',
        data: trend.data.map(d => d.availability),
        borderColor: '#6366f1',
        backgroundColor: '#6366f122',
        yAxisID: 'y',
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        borderWidth: 2
      },
      {
        label: 'P50 响应 (ms)',
        data: trend.data.map(d => d.p50 || 0),
        borderColor: '#10b981',
        backgroundColor: 'transparent',
        yAxisID: 'y1',
        borderDash: [2, 2],
        pointRadius: 0,
        borderWidth: 1.5,
        opacity: 0.7
      },
      {
        label: 'P95 响应 (ms)',
        data: trend.data.map(d => d.p95 || 0),
        borderColor: '#f59e0b',
        backgroundColor: 'transparent',
        yAxisID: 'y1',
        borderDash: [4, 4],
        pointRadius: 0,
        borderWidth: 1.5
      },
      {
        label: 'P99 响应 (ms)',
        data: trend.data.map(d => d.p99 || 0),
        borderColor: '#ef4444',
        backgroundColor: 'transparent',
        yAxisID: 'y1',
        pointRadius: rtPointRadii,
        pointBackgroundColor: rtPointColors,
        pointBorderColor: rtPointColors,
        borderWidth: 2
      }
    ]
  }

  const plugins = []
  if (baseline > 0) {
    plugins.push({
      id: 'baselineHorizontal',
      afterDraw: (chart) => {
        const { ctx, chartArea: { left, right, top, bottom }, scales: { y1 } } = chart
        if (!y1) return
        const yPos = y1.getPixelForValue(baseline)
        if (yPos < top || yPos > bottom) return
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(left, yPos)
        ctx.lineTo(right, yPos)
        ctx.strokeStyle = '#8b5cf6'
        ctx.lineWidth = 2
        ctx.setLineDash([8, 4])
        ctx.stroke()
        ctx.fillStyle = '#8b5cf6'
        ctx.font = 'bold 11px sans-serif'
        ctx.fillText(`基线: ${formatMs(baseline)}`, left + 6, yPos - 4)
        ctx.restore()
      }
    })
  }

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'top', labels: { font: { size: 11 } } },
      tooltip: {
        callbacks: {
          afterBody: (items) => {
            const idx = items[0]?.dataIndex
            const d = trend.data[idx]
            if (d) {
              const lines = [`检测次数: ${d.checks || 0}`]
              if (baseline > 0 && exceedBaseline(d.avgResponseTime)) {
                lines.push('⚠️ 超出基线阈值')
              }
              return lines.join('\n')
            }
            return ''
          }
        }
      }
    },
    scales: {
      y: {
        type: 'linear', position: 'left', min: 0, max: 100,
        title: { display: true, text: '可用率 %', font: { size: 11 } },
        grid: { color: '#f3f4f6' }
      },
      y1: {
        type: 'linear', position: 'right',
        grid: { drawOnChartArea: false },
        title: { display: true, text: '响应 ms', font: { size: 11 } }
      },
      x: {
        grid: { display: false },
        ticks: { maxTicksLimit: 12, font: { size: 10 } }
      }
    }
  }

  const exceedCount = trend.data.filter(d => exceedBaseline(d.avgResponseTime)).length

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937' }}>性能趋势分析</div>
        {baseline > 0 && (
          <div style={{ fontSize: 12, color: exceedCount > 0 ? '#dc2626' : '#6b7280' }}>
            {exceedCount > 0
              ? `⚠️ 有 ${exceedCount} 个时段超出基线阈值`
              : '✓ 所有时段均在基线范围内'}
          </div>
        )}
      </div>
      <div style={{ height }}>
        <Line data={lineData} options={{ ...lineOptions, plugins }} />
      </div>
    </div>
  )
}

export function BaselineSettings({ value, onChange, defaultBaseline = 500 }) {
  const [inputValue, setInputValue] = useState(value || defaultBaseline)
  const [enabled, setEnabled] = useState(value > 0)

  const presets = [
    { label: '快速 (100ms)', value: 100 },
    { label: '标准 (300ms)', value: 300 },
    { label: '一般 (500ms)', value: 500 },
    { label: '宽松 (1000ms)', value: 1000 },
    { label: '慢速 (2000ms)', value: 2000 }
  ]

  return (
    <div style={{
      background: '#f9fafb',
      borderRadius: 10,
      padding: 16,
      marginBottom: 20
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1f2937', marginBottom: 2 }}>
            性能基线对比
          </div>
          <div style={{ fontSize: 11, color: '#6b7280' }}>
            设定预期响应时间阈值，系统将高亮超出基线的检测点
          </div>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              const checked = e.target.checked
              setEnabled(checked)
              onChange?.(checked ? inputValue : 0)
            }}
            style={{ width: 16, height: 16 }}
          />
          <span style={{ color: '#374151' }}>启用基线对比</span>
        </label>
      </div>

      {enabled && (
        <div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            {presets.map(p => (
              <button
                key={p.value}
                onClick={() => { setInputValue(p.value); onChange?.(p.value) }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  border: inputValue === p.value ? '1px solid #6366f1' : '1px solid #d1d5db',
                  background: inputValue === p.value ? '#eef2ff' : '#fff',
                  color: inputValue === p.value ? '#4f46e5' : '#374151',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: inputValue === p.value ? 600 : 400
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: '#6b7280' }}>自定义阈值:</span>
            <input
              type="number"
              value={inputValue}
              min={10}
              disabled={!enabled}
              onChange={(e) => {
                const v = parseInt(e.target.value) || 0
                setInputValue(v)
                onChange?.(v)
              }}
              style={{
                width: 100,
                padding: '6px 10px',
                border: '1px solid #d1d5db',
                borderRadius: 6,
                fontSize: 13
              }}
            />
            <span style={{ fontSize: 12, color: '#6b7280' }}>ms</span>
          </div>
        </div>
      )}
    </div>
  )
}

export function TimeRangeSelector({ value, onChange, options = [1, 6, 12, 24, 168] }) {
  const labels = {
    1: '1小时',
    6: '6小时',
    12: '12小时',
    24: '24小时',
    168: '7天'
  }

  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {options.map(h => (
        <button
          key={h}
          onClick={() => onChange?.(h)}
          style={{
            padding: '6px 14px',
            borderRadius: 6,
            border: 'none',
            background: value === h ? '#6366f1' : '#f3f4f6',
            color: value === h ? '#fff' : '#374151',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: value === h ? 600 : 400
          }}
        >
          {labels[h] || (h < 24 ? `${h}小时` : `${h / 24}天`)}
        </button>
      ))}
    </div>
  )
}

export default {
  EmptyDataState,
  PercentileCards,
  ResponseTimeHistogram,
  PerformanceTrendChart,
  BaselineSettings,
  TimeRangeSelector
}
