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

test('builds a minute-by-minute traffic map from service start time', () => {
  const minuteClosed = [
    { Title: 'O-301', Position: 1, TimeStart: '2026-11-28 08:00:00', time_process: 10 },
    { Title: 'P-301', Position: 1, TimeStart: '2026-11-28 08:05:00', time_process: 10 },
    { Title: 'O-302', Position: 2, TimeStart: '2026-11-28 08:05:45', time_process: 10 },
    { Title: 'O-303', Position: 9, TimeStart: '2026-11-28 21:59:00', time_process: 10 },
    { Title: 'O-304', Position: 1, TimeStart: '2026-11-28 22:00:00', time_process: 10 }
  ];
  const minuteProcess = [
    { Title: 'P-302', Position: 1, TimeStart: '2026-11-28 10:30:00', TimeWait: 0 }
  ];
  const dashboard = buildDashboard({ closed: minuteClosed, process: minuteProcess, waiting: [], now, timezoneOffsetMinutes: 180 });

  assert.equal(dashboard.workstations[0].minuteTraffic.length, 840);
  assert.equal(dashboard.workstations[0].minuteTraffic[0], 1);
  assert.equal(dashboard.workstations[0].minuteTraffic[5], 1);
  assert.equal(dashboard.workstations[0].minuteTraffic[150], 1);
  assert.equal(dashboard.workstations[1].minuteTraffic[5], 1);
  assert.equal(dashboard.workstations[8].minuteTraffic[839], 1);
  assert.equal(dashboard.totals.minuteTraffic[5], 2);
  assert.equal(dashboard.totals.minuteTraffic.reduce((sum, count) => sum + count, 0), 5);
});

test('builds one wait-and-service timeline strip per accepted client', () => {
  const timelineClosed = [
    { ID: 301, Title: 'O-301', Position: 2, TimeStart: '2026-11-28 10:00:00', TimeWait: 120, time_process: 300 }
  ];
  const timelineProcess = [
    { ID: 302, Title: 'P-302', Position: 2, TimeStart: '2026-11-28 19:39:00', TimeWait: 75 }
  ];
  const dashboard = buildDashboard({ closed: timelineClosed, process: timelineProcess, waiting: [], now, timezoneOffsetMinutes: 180 });

  assert.deepEqual(dashboard.workstations[1].clientTimeline, [
    { ID: 301, Title: 'O-301', kind: 'O', status: 'closed', waitStartSeconds: 7080, serviceStartSeconds: 7200, serviceEndSeconds: 7500 },
    { ID: 302, Title: 'P-302', kind: 'P', status: 'process', waitStartSeconds: 41865, serviceStartSeconds: 41940, serviceEndSeconds: 42000 }
  ]);
});

test('splits workstation idle time by whether clients were waiting in the queue', () => {
  const idleNow = new Date('2026-11-28T05:10:00Z');
  const idleClosed = [
    { ID: 401, Title: 'O-401', Position: 1, TimeStart: '2026-11-28 08:03:00', TimeWait: 60, time_process: 120 }
  ];
  const idleWaiting = [
    { ID: 402, Title: 'P-402', Position: 0, Created: '2026-11-28 08:08:00' }
  ];
  const dashboard = buildDashboard({ closed: idleClosed, process: [], waiting: idleWaiting, now: idleNow, timezoneOffsetMinutes: 180 });

  assert.deepEqual(dashboard.workstations[0].idleSeconds, { queuePresent: 180, queueAbsent: 300 });
  assert.deepEqual(dashboard.workstations[1].idleSeconds, { queuePresent: 180, queueAbsent: 420 });
});

test('sorts the queue by creation time and calculates waiting seconds', () => {
  const dashboard = buildDashboard({ closed, process, waiting, now, timezoneOffsetMinutes: 180 });
  assert.deepEqual(dashboard.queue.map(item => item.Title), ['P-002', 'O-004']);
  assert.deepEqual(dashboard.queue.map(item => item.waitSeconds), [300, 120]);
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
