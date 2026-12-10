export function trafficAppearance(item, { selectedDate, todayDate, currentHour }) {
  const isFuture = selectedDate === todayDate && Number(item.hour) > Number(currentHour);
  if (isFuture) return { bucketClass: 'traffic-future', barClass: 'traffic-future' };
  const count = Number(item.count) || 0;
  return {
    bucketClass: '',
    barClass: count === 0 ? 'traffic-zero' : count <= 3 ? 'traffic-low' : 'traffic-high'
  };
}

export function moscowHour(value = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Moscow'
  }).formatToParts(new Date(value));
  return Number(parts.find(part => part.type === 'hour')?.value ?? 0);
}
