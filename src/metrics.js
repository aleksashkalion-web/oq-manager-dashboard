function parseSiteDate(value, offsetMinutes) {
  if (!value || value.startsWith('0000-00-00')) return null;
  const iso = value.replace(' ', 'T');
  const utcMs = Date.parse(`${iso}Z`) - offsetMinutes * 60_000;
  return Number.isNaN(utcMs) ? null : new Date(utcMs);
}

const WORKSTATION_SCHEDULES = {
  1: { 1: [600, 1140], 2: [600, 1140], 3: [600, 1140], 4: [600, 1140], 5: [600, 1140] },
  2: { 1: [600, 1140], 2: [600, 1140], 3: [600, 1140], 4: [600, 1140], 5: [600, 1140] },
  3: { 1: [720, 1260], 2: [660, 1200], 3: [660, 1200], 4: [720, 1260], 5: [660, 1200] },
  4: { 1: [630, 1140], 2: [630, 1140], 3: [630, 1140], 4: [630, 1140], 5: [630, 1140] },
  5: { 0: [540, 1260], 1: [540, 1260], 2: [540, 1260], 3: [540, 1260], 4: [540, 1260], 5: [540, 1260], 6: [540, 1260] },
  6: { 0: [540, 1260], 1: [540, 1260], 2: [540, 1260], 3: [540, 1260], 4: [540, 1260], 5: [540, 1260], 6: [540, 1260] },
  7: { 0: [540, 1260], 1: [540, 1260], 2: [540, 1260], 3: [540, 1260], 4: [540, 1260], 5: [540, 1260], 6: [540, 1260] }
};

function workstationWorkingWindow(position, now, offsetMinutes) {
  const local = new Date(now.getTime() + offsetMinutes * 60_000);
  const interval = WORKSTATION_SCHEDULES[position]?.[local.getUTCDay()];
  if (!interval) return null;
  const [startMinutes, endMinutes] = interval;
  return {
    startSeconds: (startMinutes - 8 * 60) * 60,
    endSeconds: (endMinutes - 8 * 60) * 60
  };
}

function ticketKind(title = '') {
  const kind = String(title).trim().charAt(0).toUpperCase();
  return kind === 'O' || kind === 'P' ? kind : null;
}

function serviceHour(value = '') {
  const match = String(value).match(/[ T](\d{2}):\d{2}/);
  const hour = match ? Number(match[1]) : NaN;
  return Number.isInteger(hour) && hour >= 8 && hour <= 21 ? hour : null;
}

function serviceOffsetSeconds(value = '') {
  const match = String(value).match(/[ T](\d{2}):(\d{2}):(\d{2})/);
  const hour = match ? Number(match[1]) : NaN;
  const minute = match ? Number(match[2]) : NaN;
  const second = match ? Number(match[3]) : NaN;
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || !Number.isInteger(second) || hour < 8 || hour > 21) return null;
  return (hour - 8) * 3600 + minute * 60 + second;
}

function clientInterval(ticket, serviceSeconds) {
  const serviceStartSeconds = serviceOffsetSeconds(ticket.TimeStart);
  if (serviceStartSeconds === null) return null;
  const waitSeconds = Math.max(0, Number(ticket.TimeWait) || 0);
  return {
    waitStartSeconds: Math.max(0, serviceStartSeconds - waitSeconds),
    serviceStartSeconds,
    serviceEndSeconds: Math.min(14 * 3600, serviceStartSeconds + Math.max(0, serviceSeconds))
  };
}

function operationEndSeconds(now, offsetMinutes) {
  const local = new Date(now.getTime() + offsetMinutes * 60_000);
  const seconds = (local.getUTCHours() - 8) * 3600 + local.getUTCMinutes() * 60 + local.getUTCSeconds();
  return Math.max(0, Math.min(14 * 3600, seconds));
}

function clockOffsetSeconds(value = '') {
  const match = String(value).match(/[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return null;
  return (Number(match[1]) - 8) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function breakOffsetSeconds(value = '') {
  const match = String(value).match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return (hour - 8) * 3600 + minute * 60;
}

function mergeIntervals(intervals, endSeconds) {
  const normalized = intervals
    .map(([start, end]) => [Math.max(0, start), Math.min(endSeconds, end)])
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of normalized) {
    const previous = merged.at(-1);
    if (!previous || interval[0] > previous[1]) merged.push([...interval]);
    else previous[1] = Math.max(previous[1], interval[1]);
  }
  return merged;
}

function complementIntervals(intervals, endSeconds, startSeconds = 0) {
  if (endSeconds <= startSeconds) return [];
  const idle = [];
  let cursor = startSeconds;
  for (const [start, end] of intervals) {
    if (end <= startSeconds) continue;
    const boundedStart = Math.max(startSeconds, start);
    if (boundedStart > cursor) idle.push([cursor, boundedStart]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < endSeconds) idle.push([cursor, endSeconds]);
  return idle;
}

function intervalDuration(intervals) {
  return intervals.reduce((sum, [start, end]) => sum + end - start, 0);
}

function intersectionDuration(left, right) {
  let total = 0;
  let leftIndex = 0;
  let rightIndex = 0;
  while (leftIndex < left.length && rightIndex < right.length) {
    const start = Math.max(left[leftIndex][0], right[rightIndex][0]);
    const end = Math.min(left[leftIndex][1], right[rightIndex][1]);
    if (end > start) total += end - start;
    if (left[leftIndex][1] < right[rightIndex][1]) leftIndex += 1;
    else rightIndex += 1;
  }
  return total;
}

export function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((value, index) => index === 0 ? String(value).padStart(2, '0') : String(value).padStart(2, '0')).join(':');
}

export function buildDashboard({ closed = [], process = [], waiting = [], breaks = [], workstationStates = [], now = new Date(), timezoneOffsetMinutes = 180 }) {
  const workstations = Array.from({ length: 9 }, (_, index) => {
    const position = index + 1;
    const enabled = workstationStates.find(item => Number(item?.position) === position)?.enabled !== false;
    return {
    position,
    enabled,
    status: enabled ? 'offline' : 'disabled',
    current: null,
    counts: { O: 0, P: 0 },
    seconds: { O: 0, P: 0 },
    hourlyTraffic: Array.from({ length: 14 }, (_, hourIndex) => ({ hour: hourIndex + 8, count: 0 })),
    clientIntervals: [],
    idleSeconds: { queuePresent: 0, queueAbsent: 0 }
    };
  });

  for (const ticket of closed) {
    const card = workstations[Number(ticket.Position) - 1];
    const kind = ticketKind(ticket.Title);
    if (!card?.enabled || !kind) continue;
    card.counts[kind] += 1;
    card.seconds[kind] += Math.max(0, Number(ticket.time_process) || 0);
    const hour = serviceHour(ticket.TimeStart);
    if (hour !== null) card.hourlyTraffic[hour - 8].count += 1;
    const interval = clientInterval(ticket, Math.max(0, Number(ticket.time_process) || 0));
    if (interval) card.clientIntervals.push(interval);
    card.status = 'idle';
  }

  for (const card of workstations) {
    card.averages = {
      O: card.counts.O ? Math.round(card.seconds.O / card.counts.O) : 0,
      P: card.counts.P ? Math.round(card.seconds.P / card.counts.P) : 0
    };
  }

  for (const ticket of process) {
    const card = workstations[Number(ticket.Position) - 1];
    const kind = ticketKind(ticket.Title);
    if (!card?.enabled || !kind) continue;
    const startedAt = parseSiteDate(ticket.TimeStart, timezoneOffsetMinutes);
    const elapsed = startedAt ? Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 1000)) : 0;
    card.current = { ...ticket, kind, elapsedSeconds: elapsed };
    card.status = 'busy';
    card.counts[kind] += 1;
    card.seconds[kind] += elapsed;
    const hour = serviceHour(ticket.TimeStart);
    if (hour !== null) card.hourlyTraffic[hour - 8].count += 1;
    const interval = clientInterval(ticket, elapsed);
    if (interval) card.clientIntervals.push(interval);
  }

  for (const card of workstations) {
    card.clientIntervals.sort((a, b) => a.serviceStartSeconds - b.serviceStartSeconds);
  }

  const queue = waiting
    .map(ticket => {
      const createdAt = parseSiteDate(ticket.Created, timezoneOffsetMinutes);
      return {
        ...ticket,
        kind: ticketKind(ticket.Title),
        waitSeconds: createdAt ? Math.max(0, Math.floor((now.getTime() - createdAt.getTime()) / 1000)) : 0,
        createdAt: createdAt?.toISOString() || null
      };
    })
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

  const operationEnd = operationEndSeconds(now, timezoneOffsetMinutes);
  const queueIntervals = [];
  for (const card of workstations) {
    for (const client of card.clientIntervals) {
      queueIntervals.push([client.waitStartSeconds, client.serviceStartSeconds]);
    }
  }
  for (const ticket of waiting) {
    const start = clockOffsetSeconds(ticket.Created);
    if (start !== null) queueIntervals.push([start, operationEnd]);
  }
  const mergedQueueIntervals = mergeIntervals(queueIntervals, operationEnd);
  for (const card of workstations) {
    if (!card.enabled) continue;
    const workingWindow = workstationWorkingWindow(card.position, now, timezoneOffsetMinutes);
    if (!workingWindow) continue;
    const cardOperationEnd = Math.min(operationEnd, workingWindow.endSeconds);
    if (cardOperationEnd <= workingWindow.startSeconds) continue;
    const schedule = breaks.find(item => Number(item?.position) === card.position);
    const breakIntervals = [schedule?.break1, schedule?.break2]
      .map(breakOffsetSeconds)
      .filter(start => start !== null)
      .map(start => [start, start + 30 * 60]);
    for (const number of [3, 4, 5, 6]) {
      const additionalStart = breakOffsetSeconds(schedule?.[`break${number}Start`]);
      const additionalEnd = breakOffsetSeconds(schedule?.[`break${number}End`]);
      if (additionalStart !== null && additionalEnd !== null && additionalEnd > additionalStart) {
        breakIntervals.push([additionalStart, additionalEnd]);
      }
    }
    const unavailableIntervals = mergeIntervals([
      ...card.clientIntervals.map(client => [client.serviceStartSeconds, client.serviceEndSeconds]),
      ...breakIntervals
    ], cardOperationEnd);
    const idleIntervals = complementIntervals(unavailableIntervals, cardOperationEnd, workingWindow.startSeconds);
    const queuePresent = intersectionDuration(idleIntervals, mergedQueueIntervals);
    card.idleSeconds = {
      queuePresent,
      queueAbsent: Math.max(0, intervalDuration(idleIntervals) - queuePresent)
    };
  }

  const totals = workstations.reduce((acc, card) => {
    acc.counts.O += card.counts.O;
    acc.counts.P += card.counts.P;
    acc.seconds.O += card.seconds.O;
    acc.seconds.P += card.seconds.P;
    acc.idleSeconds.queuePresent += card.idleSeconds.queuePresent;
    acc.idleSeconds.queueAbsent += card.idleSeconds.queueAbsent;
    if (card.status === 'busy') acc.busy += 1;
    return acc;
  }, {
    counts: { O: 0, P: 0 },
    seconds: { O: 0, P: 0 },
    idleSeconds: { queuePresent: 0, queueAbsent: 0 },
    busy: 0,
    queue: queue.length
  });

  totals.hourlyTraffic = Array.from({ length: 14 }, (_, hourIndex) => ({ hour: hourIndex + 8, count: 0 }));
  for (const card of workstations) {
    card.hourlyTraffic.forEach((bucket, index) => {
      totals.hourlyTraffic[index].count += bucket.count;
    });
  }

  const acceptedTotal = totals.counts.O + totals.counts.P;
  for (const card of workstations) {
    const acceptedByWorkstation = card.counts.O + card.counts.P;
    card.acceptedSharePercent = acceptedTotal
      ? Math.round(acceptedByWorkstation / acceptedTotal * 100)
      : 0;
  }

  const servedTickets = [...closed, ...process].filter(ticket => {
    const card = workstations[Number(ticket.Position) - 1];
    return card?.enabled && Number.isFinite(Number(ticket.TimeWait));
  });
  totals.totalWaitSeconds = servedTickets.reduce(
    (sum, ticket) => sum + Math.max(0, Number(ticket.TimeWait) || 0),
    queue.reduce((sum, ticket) => sum + ticket.waitSeconds, 0)
  );
  const waitUnder3Count = servedTickets.filter(ticket => Number(ticket.TimeWait) < 180).length;
  totals.waitUnder3Minutes = {
    count: waitUnder3Count,
    total: servedTickets.length,
    percent: servedTickets.length ? Math.round(waitUnder3Count / servedTickets.length * 100) : 0
  };
  totals.waitBuckets = {
    under5Minutes: servedTickets.filter(ticket => Number(ticket.TimeWait) < 300).length,
    fiveToTenMinutes: servedTickets.filter(ticket => Number(ticket.TimeWait) >= 300 && Number(ticket.TimeWait) < 600).length,
    tenMinutesOrMore: servedTickets.filter(ticket => Number(ticket.TimeWait) >= 600).length
  };

  for (const card of workstations) delete card.clientIntervals;

  return {
    generatedAt: now.toISOString(),
    workstations,
    queue,
    totals
  };
}
