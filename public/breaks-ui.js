const variableBreakSlots = ['break3', 'break4', 'break5', 'break6'];
export const breakSlotRows = [
  ['break1', 'break4'],
  ['break2', 'break5'],
  ['break3', 'break6']
];
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const rangePattern = /^((?:[01]\d|2[0-3]):[0-5]\d)[-–]((?:[01]\d|2[0-3]):[0-5]\d)$/;
const toMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));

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
