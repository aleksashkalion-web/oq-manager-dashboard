import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const defaultStates = () => Array.from({ length: 9 }, (_, index) => ({
  position: index + 1,
  enabled: true
}));

function normalizeStates(value) {
  const result = defaultStates();
  if (!Array.isArray(value)) return result;
  for (const item of value) {
    const position = Number(item?.position);
    if (!Number.isInteger(position) || position < 1 || position > 9 || typeof item.enabled !== 'boolean') continue;
    result[position - 1] = { position, enabled: item.enabled };
  }
  return result;
}

export async function loadWorkstationStates(filePath) {
  try {
    return normalizeStates(JSON.parse(await readFile(filePath, 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return defaultStates();
    throw error;
  }
}

export async function saveWorkstationState(filePath, input) {
  const position = Number(input?.position);
  if (!Number.isInteger(position) || position < 1 || position > 9) {
    throw new Error('Некорректный номер рабочего места');
  }
  if (typeof input?.enabled !== 'boolean') {
    throw new Error('Поле «включено» должно быть логическим значением');
  }
  const states = await loadWorkstationStates(filePath);
  states[position - 1] = { position, enabled: input.enabled };
  await mkdir(dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  await writeFile(temporary, `${JSON.stringify(states, null, 2)}\n`, 'utf8');
  await rename(temporary, filePath);
  return states;
}
