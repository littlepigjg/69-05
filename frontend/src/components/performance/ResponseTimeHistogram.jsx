import React, { useState } from 'react'
import {
  Chart as ChartJS, CategoryScale, LinearScale,
  Title, Tooltip, Legend, BarElement
} from 'chart.js'
import { Bar } from 'react-chartjs-2'
import { getResponseTimeLevel, getResponseTimeColor, formatMs, isExceedBaseline } from '../../lib/utils'
import { EmptyDataState } from './Common'

ChartJS.register(CategoryScale, LinearScale, Title, Tooltip, Legend, BarElement)

export function ResponseTimeHistogram({ histogram, baseline, height = 280 }) {
  const [thresholds, setThresholds] = useState({ warn: 500, danger: 1000 })

  if (!histogram || !histogram.buckets || histogram.buckets.length === 0 || histogram.total === 0) {
    return <EmptyDataState title="暂无直方图数据" message="响应时间数据不足，无法绘制分布图" />
  }

  const bucketColors = histogram.buckets.map(b => {
    const mid = (b.start + b.end) / 2
    return getResponseTimeColor(getResponseTimeLevel(mid, thresholds))
  })

  const exceedBucketCount = baseline > 0
    ? histogram.buckets.filter(b => b.start >= baseline || b.end > baseline).reduce((s, b) => s + b.count, 0)
    : 0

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
          afterBody: (items) => {
            const idx = items[0]?.dataIndex
            const b = histogram.buckets[idx]
            if (baseline > 0 && b && (b.start >= baseline || b.end > baseline)) {
              return ['⚠️ 此区间存在超出基线的请求']
            }
            return []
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
          ctx.fillStyle = 'rgba(239, 68, 68, 0.08)'
          ctx.fillRect(xPos, top, right - xPos, bottom - top)

          ctx.beginPath()
          ctx.moveTo(xPos, top)
          ctx.lineTo(xPos, bottom)
          ctx.strokeStyle = '#6366f1'
          ctx.lineWidth = 2
          ctx.setLineDash([6, 4])
          ctx.stroke()

          ctx.fillStyle = '#6366f1'
          ctx.font = 'bold 11px sans-serif'
          ctx.fillText(`📏 基线: ${formatMs(baseline)}`, xPos + 6, top + 16)
          ctx.restore()
        }
      }
    })
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937' }}>响应时间分布直方图</div>
        <div style={{ display: 'flex', gap: 16, fontSize: 12, flexWrap: 'wrap' }}>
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
          {baseline > 0 && exceedBucketCount > 0 && (
            <span style={{
              display: 'flex', alignItems: 'center', gap: 4,
              background: '#fef2f2', padding: '2px 8px', borderRadius: 4,
              color: '#dc2626', fontWeight: 600
            }}>
              ⚠️ {exceedBucketCount}个请求超基线
            </span>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={{ fontSize: 12, color: '#6b7280' }}>阈值调整:</label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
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

export default ResponseTimeHistogram
