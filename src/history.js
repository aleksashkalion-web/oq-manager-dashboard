import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function isDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function moscowDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function snapshotPath(directory, dateKey) {
  if (!isDateKey(dateKey)) throw new RangeError('Некорректная дата');
  return join(directory, `${dateKey}.json`);
}

export async function saveDashboardSnapshot(directory, dateKey, dashboard) {
  await mkdir(directory, { recursive: true });
  const target = snapshotPath(directory, dateKey);
  const temporary = `${target}.${process.pid}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(dashboard, null, 2)}\n`, 'utf8');
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
  return target;
}

function acceptedCount(dashboard) {
  return Number(dashboard?.totals?.counts?.O || 0) + Number(dashboard?.totals?.counts?.P || 0);
}

function comparableExistingCount(existing, current) {
  if (!Array.isArray(existing?.workstations) || !Array.isArray(current?.workstations)) {
    return acceptedCount(existing);
  }
  const disabledPositions = new Set(
    current.workstations.filter(card => card?.enabled === false).map(card => Number(card.position))
  );
  return existing.workstations.reduce((sum, card) => {
    if (disabledPositions.has(Number(card?.position))) return sum;
    return sum + Number(card?.counts?.O || 0) + Number(card?.counts?.P || 0);
  }, 0);
}

export async function saveDashboardSnapshotIfNotRegressed(directory, dateKey, dashboard) {
  const existing = await loadDashboardSnapshot(directory, dateKey);
  if (existing && acceptedCount(dashboard) < comparableExistingCount(existing, dashboard)) {
    return { saved: false, reason: 'accepted-count-regressed' };
  }
  const path = await saveDashboardSnapshot(directory, dateKey, dashboard);
  return { saved: true, path };
}

export async function loadDashboardSnapshot(directory, dateKey) {
  const target = snapshotPath(directory, dateKey);
  try {
    return JSON.parse(await readFile(target, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function listDashboardDates(directory) {
  try {
    const files = await readdir(directory);
    return files
      .filter(file => file.endsWith('.json'))
      .map(file => file.slice(0, -5))
      .filter(isDateKey)
      .sort((a, b) => b.localeCompare(a));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}
