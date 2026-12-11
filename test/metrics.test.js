import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboard, formatDuration } from '../src/metrics.js';

const now = new Date('2026-11-28T16:40:00Z');
const closed = [
  { ID: 1, Title: 'O-001', Position: 3, Status: 'closed', time_process: 120, TimeWait: 120 },
  { ID: 2, Title: 'P-001', Position: 3, Status: 'closed', time_process: 30, TimeWait: 180 },
  { ID: 3, Title: 'K-001', Position: 3, Status: 'closed', time_process: 999, TimeWait: 60 },
  { ID: 4, Title: 'O-002', Position: 7, Status: 'closed', time_process: 60, TimeWait: 300 }
];
const process = [
  { ID: 5, Title: 'O-003', Position: 3, Status: 'process', TimeStart: '2026-11-28 19:39:00', TimeWait: 75 }
];
const waiting = [
  { ID: 6, Title: 'P-002', Position: 0, Status: 'new', Created: '2026-11-28 19:35:00' },
  { ID: 7, Title: 'O-004', Position: 0, Status: 'new', Created: '2026-11-28 19:38:00' }
];

test('builds nine workstation cards and separates O/P totals', () => {
  const dashboard = buildDashboard({ closed, process, waiting, now, timezoneOffsetMinutes: 180 });
  assert.equal(dashboard.workstations.length, 9);
  assert.deepEqual(dashboard.workstations[2].counts, { O: 2, P: 1 });
  assert.deepEqual(dashboard.workstations[2].seconds, { O: 180, P: 30 });
  assert.deepEqual(dashboard.workstations[2].averages, { O: 120, P: 30 });
  assert.equal(dashboard.workstations[2].current.Title, 'O-003');
  assert.equal(dashboard.workstations[0].status, 'offline');
  assert.deepEqual(dashboard.workstations[0].averages, { O: 0, P: 0 });
});

test('calculates each workstation share of all accepted tickets', () => {
  const dashboard = buildDashboard({ closed, process, waiting, now, timezoneOffsetMinutes: 180 });
  assert.equal(dashboard.workstations[2].acceptedSharePercent, 75);
  assert.equal(dashboard.workstations[6].acceptedSharePercent, 25);
  assert.equal(dashboard.workstations[0].acceptedSharePercent, 0);
});

test('annuls disabled workstation data in its card and all aggregate metrics', () => {
  const workstationStates = [{ position: 3, enabled: false }];
  const dashboard = buildDashboard({ closed, process, waiting, workstationStates, now, timezoneOffsetMinutes: 180 });
  const disabled = dashboard.workstations[2];

  assert.equal(disabled.enabled, false);
  assert.equal(disabled.status, 'disabled');
  assert.equal(disabled.current, null);
  assert.deepEqual(disabled.counts, { O: 0, P: 0 });
  assert.deepEqual(disabled.seconds, { O: 0, P: 0 });
  assert.deepEqual(disabled.idleSeconds, { queuePresent: 0, queueAbsent: 0 });
  assert.equal(disabled.hourlyTraffic.reduce((sum, item) => sum + item.count, 0), 0);
  assert.deepEqual(dashboard.totals.counts, { O: 1, P: 0 });
  assert.deepEqual(dashboard.totals.seconds, { O: 60, P: 0 });
  assert.equal(dashboard.workstations[6].acceptedSharePercent, 100);
  assert.deepEqual(dashboard.totals.waitUnder3Minutes, { count: 0, total: 1, percent: 0 });
  assert.deepEqual(dashboard.totals.waitBuckets, { under5Minutes: 0, fiveToTenMinutes: 1, tenMinutesOrMore: 0 });
});

test('counts accepted clients by service-start hour for each workstation', () => {
  const trafficClosed = [
    { Title: 'O-101', Position: 1, TimeStart: '2026-11-28 08:05:00', time_process: 30 },
    { Title: 'P-101', Position: 1, TimeStart: '2026-11-28 08:55:00', time_process: 40 },
    { Title: 'O-102', Position: 1, TimeStart: '2026-11-28 10:00:00', time_process: 50 },
    { Title: 'O-103', Position: 2, TimeStart: '2026-11-28 08:30:00', time_process: 60 },
    { Title: 'O-104', Position: 1, TimeStart: '2026-11-28 22:00:00', time_process: 70 }
  ];
  const trafficProcess = [
    { Title: 'P-102', Position: 1, TimeStart: '2026-11-28 10:30:00', TimeWait: 0 }
  ];
  const dashboard = buildDashboard({ closed: trafficClosed, process: trafficProcess, waiting: [], now, timezoneOffsetMinutes: 180 });

  assert.deepEqual(dashboard.workstations[0].hourlyTraffic, [
    { hour: 8, count: 2 }, { hour: 9, count: 0 }, { hour: 10, count: 2 },
    { hour: 11, count: 0 }, { hour: 12, count: 0 }, { hour: 13, count: 0 },
    { hour: 14, count: 0 }, { hour: 15, count: 0 }, { hour: 16, count: 0 },
    { hour: 17, count: 0 }, { hour: 18, count: 0 }, { hour: 19, count: 0 },
    { hour: 20, count: 0 }, { hour: 21, count: 0 }
  ]);
  assert.equal(dashboard.workstations[1].hourlyTraffic[0].count, 1);
});

test('aggregates hourly traffic across all workstations', () => {
  const trafficClosed = [
    { Title: 'O-201', Position: 1, TimeStart: '2026-11-28 08:05:00', time_process: 10 },
    { Title: 'P-201', Position: 2, TimeStart: '2026-11-28 08:45:00', time_process: 10 },
    { Title: 'O-202', Position: 3, TimeStart: '2026-11-28 10:15:00', time_process: 10 }
  ];
  const trafficProcess = [
    { Title: 'P-202', Position: 2, TimeStart: '2026-11-28 10:30:00', TimeWait: 0 }
  ];
  const dashboard = buildDashboard({ closed: trafficClosed, process: trafficProcess, waiting: [], now, timezoneOffsetMinutes: 180 });

  assert.deepEqual(dashboard.totals.hourlyTraffic, [
    { hour: 8, count: 2 }, { hour: 9, count: 0 }, { hour: 10, count: 2 },
    { hour: 11, count: 0 }, { hour: 12, count: 0 }, { hour: 13, count: 0 },
    { hour: 14, count: 0 }, { hour: 15, count: 0 }, { hour: 16, count: 0 },
    { hour: 17, count: 0 }, { hour: 18, count: 0 }, { hour: 19, count: 0 },
    { hour: 20, count: 0 }, { hour: 21, count: 0 }
  ]);
});

test('limits idle time to each workstation weekday schedule', () => {
  const mondayBeforeOpening = buildDashboard({ closed: [], process: [], waiting: [], now: new Date('2026-11-30T06:30:00Z'), timezoneOffsetMinutes: 180 });
  assert.deepEqual(mondayBeforeOpening.workstations[0].idleSeconds, { queuePresent: 0, queueAbsent: 0 });
  assert.deepEqual(mondayBeforeOpening.workstations[4].idleSeconds, { queuePresent: 0, queueAbsent: 30 * 60 });

  const monday = buildDashboard({ closed: [], process: [], waiting: [], now: new Date('2026-11-30T10:00:00Z'), timezoneOffsetMinutes: 180 });
  assert.deepEqual(monday.workstations[0].idleSeconds, { queuePresent: 0, queueAbsent: 3 * 3600 });
  assert.deepEqual(monday.workstations[2].idleSeconds, { queuePresent: 0, queueAbsent: 1 * 3600 });
  assert.deepEqual(monday.workstations[3].idleSeconds, { queuePresent: 0, queueAbsent: 2.5 * 3600 });
  assert.deepEqual(monday.workstations[4].idleSeconds, { queuePresent: 0, queueAbsent: 4 * 3600 });

  const tuesdayAfterClose = buildDashboard({ closed: [], process: [], waiting: [], now: new Date('2026-12-01T18:00:00Z'), timezoneOffsetMinutes: 180 });
  assert.deepEqual(tuesdayAfterClose.workstations[0].idleSeconds, { queuePresent: 0, queueAbsent: 9 * 3600 });
  assert.deepEqual(tuesdayAfterClose.workstations[2].idleSeconds, { queuePresent: 0, queueAbsent: 9 * 3600 });
  assert.deepEqual(tuesdayAfterClose.workstations[3].idleSeconds, { queuePresent: 0, queueAbsent: 8.5 * 3600 });
  assert.deepEqual(tuesdayAfterClose.workstations[4].idleSeconds, { queuePresent: 0, queueAbsent: 12 * 3600 });

  const saturday = buildDashboard({ closed: [], process: [], waiting: [], now: new Date('2026-12-05T10:00:00Z'), timezoneOffsetMinutes: 180 });
  assert.deepEqual(saturday.workstations[0].idleSeconds, { queuePresent: 0, queueAbsent: 0 });
  assert.deepEqual(saturday.workstations[4].idleSeconds, { queuePresent: 0, queueAbsent: 4 * 3600 });
  assert.deepEqual(saturday.workstations[7].idleSeconds, { queuePresent: 0, queueAbsent: 0 });
});

test('splits workstation idle time by whether clients were waiting in the queue', () => {
  const idleNow = new Date('2026-11-28T06:10:00Z');
  const idleClosed = [
    { ID: 401, Title: 'O-401', Position: 5, TimeStart: '2026-11-28 09:03:00', TimeWait: 60, time_process: 120 }
  ];
  const idleWaiting = [
    { ID: 402, Title: 'P-402', Position: 0, Created: '2026-11-28 09:08:00' }
  ];
  const dashboard = buildDashboard({ closed: idleClosed, process: [], waiting: idleWaiting, now: idleNow, timezoneOffsetMinutes: 180 });

  assert.deepEqual(dashboard.workstations[4].idleSeconds, { queuePresent: 180, queueAbsent: 300 });
  assert.deepEqual(dashboard.workstations[5].idleSeconds, { queuePresent: 180, queueAbsent: 420 });
});

test('sums idle time with a live queue across enabled workstations', () => {
  const idleNow = new Date('2026-11-28T06:10:00Z');
  const idleClosed = [
    { ID: 401, Title: 'O-401', Position: 5, TimeStart: '2026-11-28 09:03:00', TimeWait: 60, time_process: 120 }
  ];
  const idleWaiting = [
    { ID: 402, Title: 'P-402', Position: 0, Created: '2026-11-28 09:08:00' }
  ];
  const dashboard = buildDashboard({ closed: idleClosed, process: [], waiting: idleWaiting, now: idleNow, timezoneOffsetMinutes: 180 });

  assert.equal(dashboard.totals.idleSeconds.queuePresent, 540);
  assert.equal(dashboard.totals.idleSeconds.queueAbsent, 1140);
});

test('excludes two fixed 30-minute workstation breaks from idle time', () => {
  const breakNow = new Date('2026-11-28T08:00:00Z');
  const dashboard = buildDashboard({
    closed: [],
    process: [],
    waiting: [],
    breaks: [{ position: 5, break1: '09:30', break2: '10:30' }],
    now: breakNow,
    timezoneOffsetMinutes: 180
  });

  assert.deepEqual(dashboard.workstations[4].idleSeconds, { queuePresent: 0, queueAbsent: 3600 });
  assert.deepEqual(dashboard.workstations[5].idleSeconds, { queuePresent: 0, queueAbsent: 7200 });
});

test('excludes a third break using its manually entered start and end', () => {
  const dashboard = buildDashboard({
    closed: [],
    process: [],
    waiting: [],
    breaks: [{ position: 5, break1: '', break2: '', break3Start: '09:15', break3End: '10:00' }],
    now: new Date('2026-11-28T08:00:00Z'),
    timezoneOffsetMinutes: 180
  });

  assert.deepEqual(dashboard.workstations[4].idleSeconds, { queuePresent: 0, queueAbsent: 4500 });
});

test('excludes four variable workstation breaks from idle time', () => {
  const dashboard = buildDashboard({
    closed: [],
    process: [],
    waiting: [],
    breaks: [{
      position: 5,
      break3Start: '09:00', break3End: '09:10',
      break4Start: '09:20', break4End: '09:30',
      break5Start: '09:40', break5End: '09:50',
      break6Start: '10:00', break6End: '10:10'
    }],
    now: new Date('2026-11-28T08:00:00Z'),
    timezoneOffsetMinutes: 180
  });

  assert.deepEqual(dashboard.workstations[4].idleSeconds, { queuePresent: 0, queueAbsent: 4800 });
});

test('sorts the queue by creation time and calculates waiting seconds', () => {
  const dashboard = buildDashboard({ closed, process, waiting, now, timezoneOffsetMinutes: 180 });
  assert.deepEqual(dashboard.queue.map(item => item.Title), ['P-002', 'O-004']);
  assert.deepEqual(dashboard.queue.map(item => item.waitSeconds), [300, 120]);
});

test('sums queue waiting time for served and currently waiting tickets', () => {
  const dashboard = buildDashboard({ closed, process, waiting, now, timezoneOffsetMinutes: 180 });
  assert.equal(dashboard.totals.totalWaitSeconds, 1155);
});

test('formats long durations without wrapping at 24 hours', () => {
  assert.equal(formatDuration(27 * 3600 + 65), '27:01:05');
});

test('calculates the percentage of served clients who waited less than three minutes', () => {
  const dashboard = buildDashboard({ closed, process, waiting, now, timezoneOffsetMinutes: 180 });
  assert.deepEqual(dashboard.totals.waitUnder3Minutes, { count: 3, total: 5, percent: 60 });
});

test('counts served clients in complete five-minute waiting ranges', () => {
  const rangeTickets = [0, 299, 300, 599, 600, 601].map((TimeWait, index) => ({
    ID: index + 1,
    Title: `O-${index + 1}`,
    Position: 1,
    Status: 'closed',
    time_process: 1,
    TimeWait
  }));
  const dashboard = buildDashboard({ closed: rangeTickets, process: [], waiting: [], now, timezoneOffsetMinutes: 180 });
  assert.deepEqual(dashboard.totals.waitBuckets, {
    under5Minutes: 2,
    fiveToTenMinutes: 2,
    tenMinutesOrMore: 2
  });
});
