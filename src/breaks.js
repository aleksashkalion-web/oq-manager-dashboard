import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const emptyBreaks = () => Array.from({ length: 9 }, (_, index) => ({
  position: index + 1,
  break1: '',
  break2: '',
  break3Start: '',
  break3End: '',
  break4Start: '',
  break4End: '',
  break5Start: '',
  break5End: '',
  break6Start: '',
  break6End: ''
}));

const variableBreakNumbers = [3, 4, 5, 6];

function validDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function requireDateKey(value) {
  if (!validDateKey(value)) throw new Error('Некорректный формат даты перерывов');
  return String(value);
}

function normalizeTime(value) {
  const time = String(value ?? '').trim();
  if (time === '') return '';
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('Некорректный формат времени перерыва');
  }
  return time;
}

function normalizeAdditionalBreak(startValue, endValue, number) {
  const start = normalizeTime(startValue);
  const end = normalizeTime(endValue);
  const startKey = `break${number}Start`;
  const endKey = `break${number}End`;
  if (!start && !end) return { [startKey]: '', [endKey]: '' };
  if (!start || !end) throw new Error('Укажите время начала и завершения дополнительного перерыва');
  const toMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  if (toMinutes(end) <= toMinutes(start)) {
    throw new Error('Завершение дополнительного перерыва должно быть позже начала');
  }
  return { [startKey]: start, [endKey]: end };
}

function normalizeVariableBreaks(value) {
  return Object.assign({}, ...variableBreakNumbers.map(number => normalizeAdditionalBreak(
    value?.[`break${number}Start`],
    value?.[`break${number}End`],
    number
  )));
}

function normalizeBreaks(value) {
  const result = emptyBreaks();
  if (!Array.isArray(value)) return result;
  for (const item of value) {
    const position = Number(item?.position);
    if (!Number.isInteger(position) || position < 1 || position > 9) continue;
    try {
      const additional = normalizeVariableBreaks(item);
      result[position - 1] = {
        position,
        break1: normalizeTime(item.break1),
        break2: normalizeTime(item.break2),
        ...additional
      };
    } catch {
      // Ignore malformed retained rows and keep a safe empty default.
    }
  }
  return result;
}

async function loadStore(filePath) {
  try {
    const parsed = JSON.parse(await readFile(filePath, 'utf8'));
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') return {};
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([dateKey]) => validDateKey(dateKey))
        .map(([dateKey, value]) => [dateKey, normalizeBreaks(value)])
    );
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
    throw error;
  }
}

export async function loadBreaks(filePath, dateKey) {
  const date = requireDateKey(dateKey);
  const store = await loadStore(filePath);
  return store[date] || emptyBreaks();
}

export async function saveWorkstationBreaks(filePath, dateKey, input) {
  const date = requireDateKey(dateKey);
  const position = Number(input?.position);
  if (!Number.isInteger(position) || position < 1 || position > 9) {
    throw new Error('Некорректный номер рабочего места');
  }
  const store = await loadStore(filePath);
  const breaks = store[date] || emptyBreaks();
  const additional = normalizeVariableBreaks(input);
  breaks[position - 1] = {
    position,
    break1: normalizeTime(input.break1),
    break2: normalizeTime(input.break2),
    ...additional
  };
  store[date] = breaks;
  await mkdir(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  await writeFile(temporary, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
  await rename(temporary, filePath);
  return breaks;
}
