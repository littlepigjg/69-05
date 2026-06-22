const moment = require('moment');
const config = require('./config');
const storage = require('./storage');

function calculatePercentile(sortedValues, percentile) {
  if (!sortedValues || sortedValues.length === 0) return 0;
  const index = (percentile / 100) * (sortedValues.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sortedValues[lower];
  const weight = index - lower;
  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
}

function calculatePercentiles(results) {
  if (!results || results.length === 0) {
    return { p50: 0, p90: 0, p95: 0, p99: 0, min: 0, max: 0, avg: 0, count: 0 };
  }

  const effective = results.filter(r => !r.is_maintenance && r.response_time_ms != null);
  if (effective.length === 0) {
    return { p50: 0, p90: 0, p95: 0, p99: 0, min: 0, max: 0, avg: 0, count: 0 };
  }

  const sorted = effective.map(r => r.response_time_ms).sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);

  return {
    p50: Math.round(calculatePercentile(sorted, 50)),
    p90: Math.round(calculatePercentile(sorted, 90)),
    p95: Math.round(calculatePercentile(sorted, 95)),
    p99: Math.round(calculatePercentile(sorted, 99)),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    avg: Math.round(sum / sorted.length),
    count: sorted.length
  };
}

function buildHistogram(results, bucketCount = 20) {
  if (!results || results.length === 0) {
    return { buckets: [], bucketSize: 0, min: 0, max: 0, total: 0 };
  }

  const effective = results.filter(r => !r.is_maintenance && r.response_time_ms != null);
  if (effective.length === 0) {
    return { buckets: [], bucketSize: 0, min: 0, max: 0, total: 0 };
  }

  const values = effective.map(r => r.response_time_ms);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const bucketSize = Math.ceil(range / bucketCount);
  const actualBucketCount = bucketSize > 0 ? Math.ceil(range / bucketSize) : 1;

  const buckets = Array.from({ length: actualBucketCount }, (_, i) => ({
    start: min + i * bucketSize,
    end: min + (i + 1) * bucketSize,
    label: bucketSize >= 1000
      ? `${((min + i * bucketSize) / 1000).toFixed(1)}s-${((min + (i + 1) * bucketSize) / 1000).toFixed(1)}s`
      : `${min + i * bucketSize}-${min + (i + 1) * bucketSize}ms`,
    count: 0,
    values: []
  }));

  for (const v of values) {
    const idx = Math.min(Math.floor((v - min) / bucketSize), actualBucketCount - 1);
    buckets[idx].count++;
    buckets[idx].values.push(v);
  }

  return {
    buckets,
    bucketSize,
    min,
    max,
    total: values.length
  };
}

function calculateAvailability(results) {
  if (!results || results.length === 0) return { availability: 0, avgResponseTime: 0, totalChecks: 0, successfulChecks: 0 };

  const effective = results.filter(r => !r.is_maintenance);
  if (effective.length === 0) return { availability: 0, avgResponseTime: 0, totalChecks: 0, successfulChecks: 0 };

  const successful = effective.filter(r => r.success);
  const availability = (successful.length / effective.length) * 100;

  const withRT = effective.filter(r => r.response_time_ms != null);
  const avgRT = withRT.length > 0
    ? withRT.reduce((sum, r) => sum + r.response_time_ms, 0) / withRT.length
    : 0;

  return {
    availability: Math.round(availability * 100) / 100,
    avgResponseTime: Math.round(avgRT),
    totalChecks: effective.length,
    successfulChecks: successful.length
  };
}

async function getTrendData(serviceId, hours = config.trendWindowHours) {
  const to = moment().toISOString();
  const from = moment().subtract(hours, 'hours').toISOString();
  const results = await storage.checkResults.getByTimeRange(serviceId, from, to);

  const slotMinutes = Math.max(5, Math.ceil((hours * 60) / 96));
  const slots = [];
  const slotData = new Map();

  let current = moment(from).startOf('minute');
  const end = moment(to).startOf('minute');

  while (current <= end) {
    const key = current.format('YYYY-MM-DD HH:mm');
    slots.push(key);
    slotData.set(key, []);
    current = current.add(slotMinutes, 'minutes');
  }

  for (const r of results) {
    const tm = moment(r.timestamp).startOf('minute');
    const slotStart = moment(from).startOf('minute');
    const diff = tm.diff(slotStart, 'minutes');
    const slotIndex = Math.floor(diff / slotMinutes);
    if (slotIndex >= 0 && slotIndex < slots.length) {
      slotData.get(slots[slotIndex]).push(r);
    }
  }

  return slots.map(slot => {
    const data = slotData.get(slot);
    const calc = calculateAvailability(data);
    return {
      timestamp: slot,
      availability: calc.availability,
      avgResponseTime: calc.avgResponseTime,
      checks: calc.totalChecks
    };
  });
}

async function getServiceStatus(serviceId) {
  const latest = await storage.checkResults.getLatest(serviceId, 1);
  if (!latest || latest.length === 0) {
    return {
      status: 'unknown',
      lastCheck: null,
      response_time_ms: null,
      error_message: null,
      in_maintenance: false
    };
  }

  const latestResult = latest[0];
  const active = await storage.maintenance.getActive(serviceId);
  const inMaintenance = active.length > 0;

  let status;
  if (inMaintenance) {
    status = 'maintenance';
  } else if (latestResult.success) {
    status = 'up';
  } else {
    status = 'down';
  }

  return {
    status,
    lastCheck: latestResult.timestamp,
    response_time_ms: latestResult.response_time_ms,
    error_message: latestResult.error_message,
    in_maintenance: inMaintenance,
    status_code: latestResult.status_code
  };
}

async function getTrendDataDetailed(serviceId, hours = config.trendWindowHours) {
  const to = moment().toISOString();
  const from = moment().subtract(hours, 'hours').toISOString();
  const results = await storage.checkResults.getByTimeRange(serviceId, from, to);

  const slotMinutes = Math.max(5, Math.ceil((hours * 60) / 96));
  const slots = [];
  const slotData = new Map();

  let current = moment(from).startOf('minute');
  const end = moment(to).startOf('minute');

  while (current <= end) {
    const key = current.format('YYYY-MM-DD HH:mm');
    slots.push(key);
    slotData.set(key, []);
    current = current.add(slotMinutes, 'minutes');
  }

  const effectiveAll = results.filter(r => !r.is_maintenance);
  for (const r of effectiveAll) {
    const tm = moment(r.timestamp).startOf('minute');
    const slotStart = moment(from).startOf('minute');
    const diff = tm.diff(slotStart, 'minutes');
    const slotIndex = Math.floor(diff / slotMinutes);
    if (slotIndex >= 0 && slotIndex < slots.length) {
      slotData.get(slots[slotIndex]).push(r);
    }
  }

  return slots.map(slot => {
    const data = slotData.get(slot);
    const calc = calculateAvailability(data);
    const percentiles = calculatePercentiles(data);
    return {
      timestamp: slot,
      availability: calc.availability,
      avgResponseTime: calc.avgResponseTime,
      checks: calc.totalChecks,
      successfulChecks: calc.successfulChecks,
      p50: percentiles.p50,
      p90: percentiles.p90,
      p95: percentiles.p95,
      p99: percentiles.p99
    };
  });
}

async function getPerformanceAnalysis(serviceId, hours = config.trendWindowHours) {
  const to = moment().toISOString();
  const from = moment().subtract(hours, 'hours').toISOString();
  const results = await storage.checkResults.getByTimeRange(serviceId, from, to);

  const effective = results.filter(r => !r.is_maintenance);
  const percentiles = calculatePercentiles(effective);
  const availability = calculateAvailability(effective);
  const histogram = buildHistogram(effective, 15);

  return {
    serviceId,
    hours,
    timeRange: { from, to },
    percentiles,
    availability,
    histogram,
    rawDataPoints: effective.length,
    excludedMaintenance: results.length - effective.length
  };
}

async function getServiceSummary(serviceId, hours = config.trendWindowHours) {
  const to = moment().toISOString();
  const from = moment().subtract(hours, 'hours').toISOString();
  const results = await storage.checkResults.getByTimeRange(serviceId, from, to);
  const stats = calculateAvailability(results);
  const percentiles = calculatePercentiles(results);
  const status = await getServiceStatus(serviceId);

  return {
    ...status,
    availability: stats.availability,
    avgResponseTime: stats.avgResponseTime,
    totalChecks: stats.totalChecks,
    successfulChecks: stats.successfulChecks,
    trendHours: hours,
    p50: percentiles.p50,
    p90: percentiles.p90,
    p95: percentiles.p95,
    p99: percentiles.p99
  };
}

module.exports = {
  calculateAvailability,
  calculatePercentiles,
  calculatePercentile,
  buildHistogram,
  getTrendData,
  getTrendDataDetailed,
  getPerformanceAnalysis,
  getServiceStatus,
  getServiceSummary
};
