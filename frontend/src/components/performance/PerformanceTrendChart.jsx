import React, { useState } from 'react'
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, Title, Tooltip, Legend, Filler
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import { formatMs, hasEnoughData } from '../../lib/utils'
import { EmptyDataState } from './Common'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler)

const RT_LINES = [
  { key: 'avgResponseTime', label: '平均响应 (ms)', color: '#3b82f6', dash: [], borderWidth: 2.5, radius: 4 },
  { key: 'p50', label: 'P50 (ms)', color: '#10b981', dash: [3, 3], borderWidth: 1.5, radius: 3 },
  { key: 'p90', label: 'P90 (ms)', color: '#0ea5e9', dash: [5, 3], borderWidth: 1.5, radius: 3 },
  { key: 'p95', label: 'P95 (ms)', color: '#f59e0b', dash: [6, 4], borderWidth: 2, radius: 4 },
  { key: 'p99', label: 'P99 (ms)', color: '#ef4444', dash: [], borderWidth: 2.5, radius: 5 }
]

function buildExceedPointStyles(trendData, baseline, lineKey, lineConfig) {
  return trendData.map(d => {
    const val = d[lineKey] || 0
    const exceed = baseline > 0 && val > baseline
    return {
      pointRadius: exceed ? lineConfig.radius + 2 : 0,
      pointBackgroundColor: exceed ? '#ef4444' : lineConfig.color,
      pointBorderColor: exceed ? '#fff' : lineConfig.color,
      pointBorderWidth: exceed ? 2 : 0,
      pointHoverRadius: exceed ? lineConfig.radius + 4 : 3
    }
  })
}

function buildExceedBgFill(trendData, baseline) {
  if (baseline <= 0) return null
  let anyExceed = false
  const data = trendData.map(d => {
    const vals = RT_LINES.map(l => d[l.key] || 0)
    const maxVal = Math.max(...vals)
    if (maxVal > baseline) anyExceed = true
    return Math.max(maxVal, baseline)
  })
  if (!anyExceed) return null
  return data
}

export function PerformanceTrendChart({ serviceId, hours = 24, baseline = 0, height = 300 }) {
  const [trend, setTrend] = useState({ data: [] })
  const [visibleLines, setVisibleLines] = useState(new Set(['avgResponseTime', 'p50', 'p95', 'p99']))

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

  const maxExceedInfo = React.useMemo(() => {
    if (baseline <= 0) return null
    const info = {}
    for (const line of RT_LINES) {
      const count = trend.data.filter(d => exceedBaseline(d[line.key] || 0)).length
      if (count > 0) info[line.key] = count
    }
    return Object.keys(info).length > 0 ? info : null
  }, [trend.data, baseline])

  const exceedBgData = buildExceedBgFill(trend.data, baseline)

  const datasets = [
    {
      label: '可用率 (%)',
      data: trend.data.map(d => d.availability),
      borderColor: '#6366f1',
      backgroundColor: '#6366f122',
      yAxisID: 'y',
      fill: true,
      tension: 0.3,
      pointRadius: 0,
      borderWidth: 2,
      order: 10
    }
  ]

  if (exceedBgData && baseline > 0) {
    datasets.push({
      label: '超限区域',
      data: Array(trend.data.length).fill(baseline),
      borderColor: 'transparent',
      backgroundColor: 'rgba(239, 68, 68, 0.1)',
      yAxisID: 'y1',
      fill: '+1',
      pointRadius: 0,
      borderWidth: 0,
      order: 20
    })
    datasets.push({
      label: '_exceedTop',
      data: exceedBgData,
      borderColor: 'transparent',
      backgroundColor: 'transparent',
      yAxisID: 'y1',
      pointRadius: 0,
      borderWidth: 0,
      order: 21
    })
  }

  for (const line of RT_LINES) {
    if (!visibleLines.has(line.key)) continue

    const styles = buildExceedPointStyles(trend.data, baseline, line.key, line)
    datasets.push({
      label: line.label,
      data: trend.data.map(d => d[line.key] || 0),
      borderColor: line.color,
      backgroundColor: 'transparent',
      yAxisID: 'y1',
      borderDash: line.dash,
      borderWidth: line.borderWidth,
      tension: 0.3,
      pointRadius: styles.map(s => s.pointRadius),
      pointBackgroundColor: styles.map(s => s.pointBackgroundColor),
      pointBorderColor: styles.map(s => s.pointBorderColor),
      pointBorderWidth: styles.map(s => s.pointBorderWidth),
      pointHoverRadius: styles.map(s => s.pointHoverRadius),
      order: 30
    })
  }

  const lineData = {
    labels: trend.data.map(d => d.timestamp),
    datasets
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
        ctx.fillRect(left, yPos - 12, 130, 18)
        ctx.fillStyle = '#fff'
        ctx.fillText(`📏 基线: ${formatMs(baseline)}`, left + 6, yPos + 1)
        ctx.restore()
      }
    })
  }

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        labels: {
          font: { size: 11 },
          filter: (item) => !item.text.startsWith('_') && item.text !== '超限区域'
        },
        onClick: (e, legendItem, legend) => {
          const text = legendItem.text
          const match = RT_LINES.find(l => text.startsWith(l.label.split(' ')[0]))
          if (match) {
            const newSet = new Set(visibleLines)
            if (newSet.has(match.key)) newSet.delete(match.key)
            else newSet.add(match.key)
            setVisibleLines(newSet)
          } else {
            const ci = legend.chart
            const index = legendItem.datasetIndex
            ci.setDatasetVisibility(index, !ci.isDatasetVisible(index))
            ci.update()
          }
        }
      },
      tooltip: {
        callbacks: {
          title: (items) => {
            const idx = items[0]?.dataIndex
            const d = trend.data[idx]
            if (!d) return ''
            const parts = [d.timestamp]
            if (baseline > 0) {
              const anyExceed = RT_LINES.some(l => exceedBaseline(d[l.key] || 0))
              if (anyExceed) parts.push('⚠️ 检测到基线超限')
            }
            return parts.join('  ')
          },
          label: (ctx) => {
            const raw = ctx.raw || 0
            const label = ctx.dataset.label || ''
            if (label === '超限区域' || label.startsWith('_')) return null
            let suffix = ''
            for (const line of RT_LINES) {
              if (label.startsWith(line.label.split(' ')[0])) {
                if (exceedBaseline(raw)) {
                  suffix = '  ⚠️ 超基线'
                }
                break
              }
            }
            if (label.includes('可用率')) {
              return `${label}: ${raw.toFixed(2)}%`
            }
            return `${label}: ${formatMs(raw)}${suffix}`
          },
          afterBody: (items) => {
            const idx = items[0]?.dataIndex
            const d = trend.data[idx]
            if (d) {
              const lines = [`检测次数: ${d.checks || 0}`]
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

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937' }}>性能趋势分析</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {baseline > 0 && maxExceedInfo && (
            <div style={{
              fontSize: 11,
              color: '#fff',
              background: '#dc2626',
              padding: '4px 10px',
              borderRadius: 999,
              fontWeight: 600
            }}>
              ⚠️ 基线超限: {
                Object.entries(maxExceedInfo)
                  .map(([k, v]) => `${RT_LINES.find(l => l.key === k)?.label.split(' ')[0] || k} ${v}次`)
                  .join(' · ')
              }
            </div>
          )}
          {baseline > 0 && !maxExceedInfo && (
            <div style={{
              fontSize: 11,
              color: '#065f46',
              background: '#d1fae5',
              padding: '4px 10px',
              borderRadius: 999,
              fontWeight: 600
            }}>
              ✓ 所有指标均在基线范围内
            </div>
          )}
          <div style={{ display: 'flex', gap: 4, fontSize: 11 }}>
            {RT_LINES.map(l => (
              <button
                key={l.key}
                onClick={() => {
                  const newSet = new Set(visibleLines)
                  if (newSet.has(l.key)) newSet.delete(l.key)
                  else newSet.add(l.key)
                  setVisibleLines(newSet)
                }}
                style={{
                  padding: '3px 8px',
                  borderRadius: 4,
                  border: `1px solid ${visibleLines.has(l.key) ? l.color : '#d1d5db'}`,
                  background: visibleLines.has(l.key) ? `${l.color}11` : '#f9fafb',
                  color: visibleLines.has(l.key) ? l.color : '#6b7280',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 500
                }}
              >
                {l.label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div style={{ height }}>
        <Line data={lineData} options={{ ...lineOptions, plugins }} />
      </div>
    </div>
  )
}

export default PerformanceTrendChart
