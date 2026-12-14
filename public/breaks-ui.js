const variableBreakSlots = ['break3', 'break4', 'break5', 'break6'];
export const breakSlots = ['break1', 'break2', 'break3', 'break4', 'break5', 'break6'];
export const breakSlotRows = [
  ['break1', 'break4'],
  ['break2', 'break5'],
  ['break3', 'break6']
];
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const rangePattern = /^((?:[01]\d|2[0-3]):[0-5]\d)[-–]((?:[01]\d|2[0-3]):[0-5]\d)$/;
const toMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

const rangeValue = (item, number) => item?.[`break${number}Start`] && item?.[`break${number}End`]
  ? `${item[`break${number}Start`]}-${item[`break${number}End`]}`
  : '';

function breakInputHtml(item, slot) {
  const number = Number(slot.replace('break', ''));
  if (number <= 2) {
    return `<input type="text" inputmode="numeric" maxlength="5" placeholder="${number}" value="${item?.[slot] ?? ''}" data-position="${item.position}" data-slot="${slot}" aria-label="Рабочее место ${item.position}, обед ${number} на 30 минут">`;
  }
  return `<input class="break-range" type="text" maxlength="11" placeholder="${number}" value="${rangeValue(item, number)}" data-position="${item.position}" data-slot="${slot}" aria-label="Рабочее место ${item.position}, перерыв ${number}: начало и завершение">`;
}

export function workstationBreaksHtml(item) {
  return `<div class="workspace-breaks break-row" data-position="${item.position}" aria-label="Перерывы рабочего места ${item.position}">${breakSlots.map(slot => breakInputHtml(item, slot)).join('')}</div>`;
}

export function buildBreakPayload(date, position, values) {
  const payload = {
    date,
    position: Number(position),
    break1: String(values.break1 ?? '').trim(),
    break2: String(values.break2 ?? '').trim()
  };
  const invalidSlots = [];
  if (payload.break1 && !timePattern.test(payload.break1)) invalidSlots.push('break1');
  if (payload.break2 && !timePattern.test(payload.break2)) invalidSlots.push('break2');

  for (const slot of variableBreakSlots) {
    const value = String(values[slot] ?? '').trim();
    const match = value.match(rangePattern);
    const ordered = match && toMinutes(match[2]) > toMinutes(match[1]);
    if (value && !ordered) invalidSlots.push(slot);
    payload[`${slot}Start`] = ordered ? match[1] : '';
    payload[`${slot}End`] = ordered ? match[2] : '';
  }

  return { valid: invalidSlots.length === 0, invalidSlots, payload };
}
