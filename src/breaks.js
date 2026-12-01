import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const emptyBreaks = () => Array.from({ length: 9 }, (_, index) => ({
  position: index + 1,
  break1: '',
  break2: ''
}));

function normalizeTime(value) {
  const time = String(value ?? '').trim();
  if (time === '') return '';
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new Error('Некорректный формат времени перерыва');
  }
  return time;
}

function normalizeBreaks(value) {
  const result = emptyBreaks();
  if (!Array.isArray(value)) return result;
  for (const item of value) {
    const position = Number(item?.position);
    if (!Number.isInteger(position) || position < 1 || position > 9) continue;
    try {
      result[position - 1] = {
        position,
        break1: normalizeTime(item.break1),
        break2: normalizeTime(item.break2)
      };
    } catch {
      // Ignore malformed retained rows and keep a safe empty default.
    }
  }
  return result;
}

export async function loadBreaks(filePath) {
  try {
    return normalizeBreaks(JSON.parse(await readFile(filePath, 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return emptyBreaks();
    throw error;
  }
}

export async function saveWorkstationBreaks(filePath, input) {
  const position = Number(input?.position);
  if (!Number.isInteger(position) || position < 1 || position > 9) {
    throw new Error('Некорректный номер рабочего места');
  }
  const breaks = await loadBreaks(filePath);
  breaks[position - 1] = {
    position,
    break1: normalizeTime(input.break1),
    break2: normalizeTime(input.break2)
  };
  await mkdir(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  await writeFile(temporary, `${JSON.stringify(breaks, null, 2)}\n`, 'utf8');
  await rename(temporary, filePath);
  return breaks;
}
