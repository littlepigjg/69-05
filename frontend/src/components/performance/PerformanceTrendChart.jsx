import React, { useState } from 'react'
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement,
  LineElement, Title, Tooltip, Legend, Filler
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import {
  formatMs,
  hasEnoughData,
  PERCENTILE_META,
  isExceedBaseline,
  checkAllExceed,
  buildExceedPointStyles,
  getExceedSummary
} from '../../lib/utils'
import { EmptyDataState } from './Common'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler)

const RT_LINE_CONFIG = {
  avgResponseTime: { dash: [], borderWidth: 2.5, fillOpacity: 0.08 },
  p50: { dash: [3, 3], borderWidth: 1.5, fillOpacity: 0.05 },
  p90: { dash: [5, 3], borderWidth: 1.5, fillOpacity: 0.07 },
  p95: { dash: [6, 4], borderWidth: 2, fillOpacity: 0.1 },
  p99: { dash: [], borderWidth: 2.5, fillOpacity: 0.15 }
}

const DEFAULT_VISIBLE = new Set(['avgResponseTime', 'p50', 'p95', 'p99'])

export function PerformanceTrendChart({ serviceId, hours = 24, baseline = 0, height = 300 }) {
  const [trend, setTrend] = useState({ data: [] })
  const [visibleLines, setVisibleLines] = useState(DEFAULT_VISIBLE)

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

  const exceedInfo = React.useMemo(
    () => (baseline > 0 ? checkAllExceed(trend.data, baseline) : null),
    [trend.data, baseline]
  )

  const exceedSummary = React.useMemo(
    () => getExceedSummary(exceedInfo),
    [exceedInfo]
  )

  const hasAnyExceed = exceedSummary && exceedSummary.length > 0

  const datasets = React.useMemo(() => {
    const result = [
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

    const fillEntries = []
    for (const [key, meta] of Object.entries(PERCENTILE_META)) {
      if (!visibleLines.has(key)) continue
      const config = RT_LINE_CONFIG[key] || { dash: [], borderWidth: 2, fillOpacity: 0.1 }
      const styles = buildExceedPointStyles(trend.data, baseline, key)
      const hasAnyExceed = styles.some(s => s.exceed)

      if (baseline > 0 && hasAnyExceed) {
        const alpha = Math.round((config.fillOpacity || 0.1) * 255).toString(16).padStart(2, '0')
        const fillColor = `${meta.color}${alpha}`

        const fillData = trend.data.map(d => {
          const val = d[key] || 0
          return isExceedBaseline(val, baseline) ? val : null
        })

        fillEntries.push({
          key: `_fill_${key}`,
          label: `_fill_${meta.label}`,
          data: fillData,
          borderColor: 'transparent',
          backgroundColor: fillColor,
          yAxisID: 'y1',
          fill: { value: baseline },
          pointRadius: 0,
          borderWidth: 0,
          tension: 0.3,
          order: 20 + (meta.weight || 0)
        })
      }

      result.push({
        key,
        label: `${meta.label} (${meta.unit})`,
        data: trend.data.map(d => d[key] || 0),
        borderColor: meta.color,
        backgroundColor: 'transparent',
        yAxisID: 'y1',
        borderDash: config.dash,
        borderWidth: config.borderWidth,
        tension: 0.3,
        pointRadius: styles.map(s => s.pointRadius),
        pointBackgroundColor: styles.map(s => s.pointBackgroundColor),
        pointBorderColor: styles.map(s => s.pointBorderColor),
        pointBorderWidth: styles.map(s => s.pointBorderWidth),
        pointHoverRadius: styles.map(s => s.pointHoverRadius),
        order: 50 + (meta.weight || 0)
      })
    }

    return [...result, ...fillEntries]
  }, [trend.data, baseline, visibleLines])

  const lineData = {
    labels: trend.data.map(d => d.timestamp),
    datasets
  }

  const plugins = React.useMemo(() => {
    const result = []
    if (baseline > 0) {
      result.push({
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
          const text = `📏 基线: ${formatMs(baseline)}`
          const textWidth = ctx.measureText(text).width + 12
          ctx.fillRect(left, yPos - 12, textWidth, 18)
          ctx.fillStyle = '#ffffff'
          ctx.fillText(text, left + 6, yPos + 1)
          ctx.restore()
        }
      })
    }
    return result
  }, [baseline])

  const lineOptions = React.useMemo(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        labels: {
          font: { size: 11 },
          filter: (item) => {
            const ds = lineData.datasets[item.datasetIndex]
            return ds && !ds.label?.startsWith('_')
          }
        },
        onClick: (e, legendItem, legend) => {
          const ds = lineData.datasets[legendItem.datasetIndex]
          if (ds && ds.key && PERCENTILE_META[ds.key]) {
            const newSet = new Set(visibleLines)
            if (newSet.has(ds.key)) newSet.delete(ds.key)
            else newSet.add(ds.key)
            setVisibleLines(newSet)
          } else {
            const ci = legend.chart
            const targetKey = ds?.key
            lineData.datasets.forEach((d, i) => {
              if (targetKey && (d.key === targetKey || d.key === `_fill_${targetKey}`)) {
                const newVisible = !ci.isDatasetVisible(legendItem.datasetIndex)
                ci.setDatasetVisibility(i, newVisible)
              }
            })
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
            if (exceedInfo) {
              const exceededKeys = Object.keys(exceedInfo).filter(
                k => exceedInfo[k].points.some(p => p.timestamp === d.timestamp)
              )
              if (exceededKeys.length > 0) {
                parts.push(`⚠️ ${exceededKeys.map(k => PERCENTILE_META[k]?.shortLabel || k).join('/')} 超基线`)
              }
            }
            return parts.join('  ')
          },
          label: (ctx) => {
            const raw = ctx.raw || 0
            const label = ctx.dataset.label || ''
            const ds = lineData.datasets[ctx.datasetIndex]

            if (label.startsWith('_fill_') || ds?.key?.startsWith('_fill_')) return null
            if (raw === null || raw === undefined) return null

            let suffix = ''
            if (ds && ds.key && PERCENTILE_META[ds.key]) {
              if (isExceedBaseline(raw, baseline)) {
                suffix = '  ⚠️ 超基线'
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
              if (baseline > 0) {
                lines.push(`基线阈值: ${formatMs(baseline)}`)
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
  }), [trend.data, baseline, visibleLines, exceedInfo, lineData.datasets])

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937' }}>性能趋势分析</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          {baseline > 0 && (
            <>
              {hasAnyExceed ? (
                <div style={{
                  fontSize: 11,
                  color: '#ffffff',
                  background: '#dc2626',
                  padding: '4px 10px',
                  borderRadius: 999,
                  fontWeight: 600
                }}>
                  ⚠️ 基线超限: {exceedSummary.join(' · ')}
                </div>
              ) : (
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
            </>
          )}
          <div style={{ display: 'flex', gap: 4, fontSize: 11 }}>
            {Object.entries(PERCENTILE_META).map(([key, meta]) => (
              <button
                key={key}
                onClick={() => {
                  const newSet = new Set(visibleLines)
                  if (newSet.has(key)) newSet.delete(key)
                  else newSet.add(key)
                  setVisibleLines(newSet)
                }}
                style={{
                  padding: '3px 8px',
                  borderRadius: 4,
                  border: `1px solid ${visibleLines.has(key) ? meta.color : '#d1d5db'}`,
                  background: visibleLines.has(key) ? `${meta.color}11` : '#f9fafb',
                  color: visibleLines.has(key) ? meta.color : '#6b7280',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 500,
                  position: 'relative'
                }}
                title={`${meta.label} - 点击${visibleLines.has(key) ? '隐藏' : '显示'}`}
              >
                {exceedInfo?.[key]?.hasExceed && (
                  <span style={{
                    position: 'absolute',
                    top: -3,
                    right: -3,
                    width: 8,
                    height: 8,
                    background: '#ef4444',
                    borderRadius: '50%',
                    border: '1px solid #fff'
                  }} />
                )}
                {meta.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>
      {baseline > 0 && hasAnyExceed && (
        <div style={{
          fontSize: 11,
          color: '#92400e',
          background: '#fef3c7',
          padding: '6px 12px',
          borderRadius: 6,
          marginBottom: 12
        }}>
          💡 红色圆点标记表示对应指标在该时点超出基线阈值，鼠标悬停可查看具体数值
        </div>
      )}
      <div style={{ height }}>
        <Line data={lineData} options={{ ...lineOptions, plugins }} />
      </div>
    </div>
  )
}

export default PerformanceTrendChart
