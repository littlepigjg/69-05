import React from 'react'
import { formatMs, getResponseTimeLevel, getResponseTimeColor } from '../../lib/utils'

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

export function BaselineSettings({ value, onChange, defaultBaseline = 500 }) {
  const [inputValue, setInputValue] = React.useState(value || defaultBaseline)
  const [enabled, setEnabled] = React.useState(value > 0)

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
            设定预期响应时间阈值，系统将高亮超出基线的所有检测点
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

export default {
  EmptyDataState,
  TimeRangeSelector,
  BaselineSettings
}
