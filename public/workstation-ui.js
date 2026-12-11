export function workstationTotalMetric(type, count, duration) {
  const service = type === 'P' ? 'P' : 'O';
  const total = Math.max(0, Math.floor(Number(count) || 0));
  const serviceClass = service.toLowerCase();
  return `<div class="metric metric-total metric-${serviceClass}-total" title="${total} ${service} Всего ${duration}"><div class="metric-total-line"><strong>${total}</strong><span class="ticket-dot ${serviceClass}">${service}</span><span class="metric-total-label">Всего</span><span class="metric-total-duration">${duration}</span></div></div>`;
}
