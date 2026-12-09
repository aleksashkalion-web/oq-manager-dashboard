const workspaces = document.querySelector('#workspaces');
const queue = document.querySelector('#queue');
const empty = document.querySelector('#empty');
const sync = document.querySelector('#sync');
const summary = document.querySelector('#summary');
const totalTraffic = document.querySelector('#total-traffic');
const toast = document.querySelector('#toast');
const dateButton = document.querySelector('#date-button');
const datePicker = document.querySelector('#date-picker');
const datePrev = document.querySelector('#date-prev');
const dateNext = document.querySelector('#date-next');
const breaksList = document.querySelector('#breaks-list');
let latestData = null;
let selectedDate = null;
let todayDate = null;
let availableDates = [];
let clockTimer;

const duration = value => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds % 3600 / 60);
  const s = seconds % 60;
  return [h,m,s].map(v => String(v).padStart(2,'0')).join(':');
};
const durationWithoutSeconds = value => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  const hours = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor(seconds % 3600 / 60)).padStart(2, '0');
  return `${hours} ч. ${minutes} мин.`;
};
const durationMinutes = value => `${Math.floor(Math.max(0, Number(value) || 0) / 60)} мин.`;
const durationMinutesOrDash = value => Number.isFinite(Number(value)) ? durationMinutes(value) : '—';
const durationCompact = value => {
  const minutes = Math.floor(Math.max(0, Number(value) || 0) / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} ч ${minutes % 60} м` : `${minutes} мин.`;
};
const timeOnly = value => value ? new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}).format(new Date(value)) : '—';
const displayDate = value => value ? value.split('-').reverse().join('.') : 'Дата';

function updateDateControls(){
  dateButton.textContent = selectedDate ? `Дата · ${displayDate(selectedDate)}` : 'Дата';
  datePicker.value = selectedDate || '';
  datePicker.max = todayDate || '';
  const dates = [...availableDates].sort();
  datePrev.disabled = !dates.some(date => date < selectedDate);
  dateNext.disabled = !dates.some(date => date > selectedDate);
}

async function loadDates(){
  const response = await fetch('/api/dates',{cache:'no-store'});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  todayDate = data.today;
  availableDates = data.dates || [todayDate];
  const requestedDate = new URLSearchParams(location.search).get('date');
  selectedDate = requestedDate || todayDate;
  updateDateControls();
}

function renderBreaks(items){
  breaksList.innerHTML = items.map(item => `<div class="break-row">
    <strong>${item.position}</strong>
    <input type="text" inputmode="numeric" maxlength="5" placeholder="--:--" value="${item.break1}" data-position="${item.position}" data-slot="break1" aria-label="Рабочее место ${item.position}, первый перерыв">
    <input type="text" inputmode="numeric" maxlength="5" placeholder="--:--" value="${item.break2}" data-position="${item.position}" data-slot="break2" aria-label="Рабочее место ${item.position}, второй перерыв">
    <input class="break-range" type="text" maxlength="11" placeholder="--:–––:--" value="${item.break3Start && item.break3End ? `${item.break3Start}-${item.break3End}` : ''}" data-position="${item.position}" data-slot="break3" aria-label="Рабочее место ${item.position}, дополнительный перерыв: начало и завершение">
  </div>`).join('');
}

async function loadBreaks(){
  const response = await fetch(`/api/breaks?date=${encodeURIComponent(selectedDate)}`,{cache:'no-store'});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  renderBreaks(data.breaks);
}

async function saveBreakInput(input){
  const row = input.closest('.break-row');
  const values = [...row.querySelectorAll('input')];
  const rangeValue = values.find(item => item.dataset.slot === 'break3').value.trim();
  const rangeMatch = rangeValue.match(/^((?:[01]\d|2[0-3]):[0-5]\d)[-–]((?:[01]\d|2[0-3]):[0-5]\d)$/);
  const toMinutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const rangeOrdered = !rangeMatch || toMinutes(rangeMatch[2]) > toMinutes(rangeMatch[1]);
  const payload = {
    date: selectedDate,
    position: Number(input.dataset.position),
    break1: values.find(item => item.dataset.slot === 'break1').value.trim(),
    break2: values.find(item => item.dataset.slot === 'break2').value.trim(),
    break3Start: rangeMatch?.[1] || '',
    break3End: rangeMatch?.[2] || ''
  };
  const validTime = value => value === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!validTime(payload.break1) || !validTime(payload.break2) || (rangeValue !== '' && (!rangeMatch || !rangeOrdered))) {
    input.classList.add('invalid');
    toast.textContent = 'Введите время в формате ЧЧ:ММ, диапазон — ЧЧ:ММ-ЧЧ:ММ';
    toast.hidden = false;
    return;
  }
  input.classList.remove('invalid');
  const response = await fetch('/api/breaks',{
    method:'PUT',
    headers:{'content-type':'application/json'},
    body:JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  renderBreaks(data.breaks);
  const saved = breaksList.querySelector(`input[data-position="${payload.position}"][data-slot="${input.dataset.slot}"]`);
  saved?.classList.add('saved');
  setTimeout(() => saved?.classList.remove('saved'), 900);
}

async function toggleWorkstation(button){
  const position = Number(button.dataset.position);
  const enabled = button.dataset.enabled !== 'true';
  button.disabled = true;
  const response = await fetch('/api/workstations',{
    method:'PUT',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({ position, enabled })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  await refresh();
}

async function selectDate(date){
  if (!date || date > todayDate) return;
  selectedDate = date;
  const url = new URL(location.href);
  if (date === todayDate) url.searchParams.delete('date');
  else url.searchParams.set('date', date);
  history.replaceState({}, '', url);
  updateDateControls();
  await Promise.all([refresh(), loadBreaks()]);
}

function adjacentDate(direction){
  const dates = [...availableDates].sort();
  return direction < 0
    ? dates.filter(date => date < selectedDate).at(-1)
    : dates.find(date => date > selectedDate);
}

function renderSummary(data){
  const cards = [
    ['ВОО', `${data.totals.waitUnder3Minutes?.percent ?? 0}%`],
    ['Ожидание', durationCompact(data.totals.totalWaitSeconds)],
    ['<i class="clock-icon" aria-hidden="true"></i>Простой', durationCompact(data.totals.idleSeconds?.queuePresent), 'summary-idle', 'Общее время без активного талона при наличии талонов в очереди'],
    ['<i class="clock-icon" aria-hidden="true"></i>Нет очереди', durationCompact(data.totals.idleSeconds?.queueAbsent), 'summary-idle-empty', 'Общее время без активного талона при отсутствии талонов в очереди'],
    ['< 5 мин', data.totals.waitBuckets?.under5Minutes ?? 0],
    ['5-10 мин', data.totals.waitBuckets?.fiveToTenMinutes ?? 0],
    ['> 10 мин', data.totals.waitBuckets?.tenMinutesOrMore ?? 0],
    ['Принято O', data.totals.counts.O],
    ['Принято P', data.totals.counts.P]
  ];
  summary.innerHTML = cards.map(([label,value,className = '',title = '']) => `<div class="summary-card ${className}"${title ? ` title="${title}"` : ''}><span class="summary-card-label">${label}</span><strong>${value}</strong></div>`).join('');
}

function renderTotalTraffic(data){
  const traffic = data.totals.hourlyTraffic ?? [];
  const trafficMax = Math.max(1, ...traffic.map(item => item.count));
  totalTraffic.innerHTML = traffic.map(item => `<div class="traffic-hour" title="${item.hour}:00 — ${item.count} клиентов">
    <span class="traffic-count">${item.count}</span>
    <span class="traffic-bar-track"><i class="traffic-bar ${item.count === 0 ? 'traffic-zero' : item.count <= 3 ? 'traffic-low' : 'traffic-high'}" style="--traffic-level:${item.count / trafficMax}"></i></span>
    <span class="traffic-label">${item.hour}</span>
  </div>`).join('');
}

function renderWorkspaces(data){
  workspaces.innerHTML = data.workstations.map(card => {
    const enabled = card.enabled !== false;
    const busy = enabled && card.status === 'busy';
    const overdue = busy && card.current.elapsedSeconds >= 900;
    const traffic = card.hourlyTraffic ?? [];
    const trafficMax = Math.max(1, ...traffic.map(item => item.count));
    const trafficChart = `<div class="traffic-chart" aria-label="Почасовой трафик рабочего места ${card.position}">
      ${traffic.map(item => `<div class="traffic-hour" title="${item.hour}:00 — ${item.count} клиентов">
        <span class="traffic-count">${item.count}</span>
        <span class="traffic-bar-track"><i class="traffic-bar ${item.count === 0 ? 'traffic-zero' : item.count <= 3 ? 'traffic-low' : 'traffic-high'}" style="--traffic-level:${item.count / trafficMax}"></i></span>
        <span class="traffic-label">${item.hour}</span>
      </div>`).join('')}
    </div>`;
    const current = !enabled
      ? `<div class="current"><span class="idle-text">Рабочее место выключено</span></div>`
      : busy ? `
      <div class="current">
        <div><div class="current-ticket">${card.current.Title}</div><small>ожидал ${duration(card.current.TimeWait)}</small></div>
        <div class="timer" data-start="${card.current.TimeStart}" data-base="${card.current.elapsedSeconds}">${duration(card.current.elapsedSeconds)}<small> в работе</small></div>
      </div>` : `<div class="current"><span class="idle-text">Нет активного талона</span></div>`;
    return `<article class="workspace ${busy ? 'busy' : ''} ${overdue ? 'overdue' : ''} ${enabled ? '' : 'disabled'}" data-position="${card.position}">
      <div class="workspace-head">
        <div class="workspace-kpis">
          <div class="workspace-title"><span class="workspace-number" aria-label="Рабочее место ${card.position}">${card.position}</span></div>
          <div class="accepted-share" title="Доля принятых талонов рабочего места от общего количества"><span>Доля</span><strong>${card.acceptedSharePercent ?? 0}%</strong></div>
        </div>
        <div class="workspace-state-controls">
          <button class="workstation-toggle" type="button" data-position="${card.position}" data-enabled="${enabled}" aria-pressed="${enabled}" aria-label="${enabled ? 'Выключить' : 'Включить'} рабочее место ${card.position}" ${data.isHistorical ? 'disabled' : ''}><i></i><span>${enabled ? 'ВКЛ' : 'ВЫКЛ'}</span></button>
          <span class="status-pill"><i></i>${enabled ? (busy ? 'занято' : 'свободно') : 'не работает'}</span>
        </div>
      </div>
      ${current}
      ${trafficChart}
      <div class="metrics metrics-extended">
        <div class="metric metric-total metric-o-total"><div class="metric-label"><span class="ticket-dot o">O</span><span>Всего</span></div><div class="metric-line"><strong>${card.counts.O}</strong><span>${durationWithoutSeconds(card.seconds.O)}</span></div></div>
        <div class="metric metric-total metric-p-total"><div class="metric-label"><span class="ticket-dot p">P</span><span>Всего</span></div><div class="metric-line"><strong>${card.counts.P}</strong><span>${durationWithoutSeconds(card.seconds.P)}</span></div></div>
        <div class="metric metric-mini average" title="Среднее время талонов O"><div class="metric-label"><span class="ticket-dot o">O</span><span class="average-short">Сред.</span></div><div class="metric-line"><span>${durationMinutes(card.averages?.O ?? 0)}</span></div></div>
        <div class="metric metric-mini average" title="Среднее время талонов P"><div class="metric-label"><span class="ticket-dot p">P</span><span class="average-short">Сред.</span></div><div class="metric-line"><span>${durationMinutes(card.averages?.P ?? 0)}</span></div></div>
        <div class="metric metric-mini idle-metric idle-queue" title="Время без активного талона при наличии талонов в очереди"><div class="metric-label"><span class="ticket-dot idle-dot queue-dot"><i class="clock-icon" aria-hidden="true"></i></span><span>Очередь</span></div><div class="metric-line"><span>${durationMinutesOrDash(card.idleSeconds?.queuePresent)}</span></div></div>
        <div class="metric metric-mini idle-metric idle-empty" title="Время без активного талона при отсутствии талонов в очереди"><div class="metric-label"><span class="ticket-dot idle-dot empty-dot"><i class="clock-icon" aria-hidden="true"></i></span><span>Нет очереди</span></div><div class="metric-line"><span>${durationMinutesOrDash(card.idleSeconds?.queueAbsent)}</span></div></div>
      </div>
    </article>`;
  }).join('');
}

function renderQueue(data){
  empty.hidden = data.queue.length !== 0;
  queue.innerHTML = data.queue.map(item => `<tr>
    <td><span class="queue-ticket">${item.Title}</span></td>
    <td><span class="wait ${item.waitSeconds >= 900 ? 'long' : ''}">${duration(item.waitSeconds)}</span></td>
  </tr>`).join('');
}

function render(data){
  latestData = data;
  selectedDate = data.selectedDate || selectedDate;
  updateDateControls();
  renderTotalTraffic(data);
  renderSummary(data);
  renderWorkspaces(data);
  renderQueue(data);
  if (data.isHistorical) {
    sync.className = 'sync archived';
    sync.querySelector('span').textContent = `Итог ${displayDate(data.selectedDate)} · 23:59`;
  } else {
    sync.className = data.mode === 'mock' ? 'sync' : 'sync online';
    sync.querySelector('span').textContent = data.mode === 'mock'
      ? `Демо-данные · ${timeOnly(data.generatedAt)}`
      : `Обновлено ${timeOnly(data.generatedAt)}`;
  }
  toast.hidden = true;
}

function tick(){
  if (!latestData || latestData.isHistorical) return;
  document.querySelectorAll('.timer[data-base]').forEach(node => {
    const generated = new Date(latestData.generatedAt).getTime();
    const extra = Math.max(0, Math.floor((Date.now() - generated) / 1000));
    const elapsed = Number(node.dataset.base) + extra;
    node.firstChild.textContent = duration(elapsed);
    node.closest('.workspace')?.classList.toggle('overdue', elapsed >= 900);
  });
  document.querySelectorAll('.wait').forEach((node,index) => {
    const item = latestData.queue[index];
    if (!item) return;
    const extra = Math.max(0, Math.floor((Date.now() - new Date(latestData.generatedAt).getTime()) / 1000));
    node.textContent = duration(item.waitSeconds + extra);
    node.classList.toggle('long', item.waitSeconds + extra >= 900);
  });
}

async function refresh(){
  try {
    const query = selectedDate && selectedDate !== todayDate ? `?date=${encodeURIComponent(selectedDate)}` : '';
    const response = await fetch(`/api/dashboard${query}`,{cache:'no-store'});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    render(data);
  } catch (error) {
    sync.className = 'sync error';
    sync.querySelector('span').textContent = 'Нет синхронизации';
    toast.textContent = `Не удалось получить данные: ${error.message}`;
    toast.hidden = false;
  }
}

workspaces.innerHTML = Array.from({length:9},(_,i)=>`<div class="workspace skeleton" aria-label="Загрузка рабочего места ${i+1}"></div>`).join('');
dateButton.addEventListener('click', () => {
  if (typeof datePicker.showPicker === 'function') datePicker.showPicker();
  else datePicker.click();
});
datePicker.addEventListener('change', () => selectDate(datePicker.value));
datePrev.addEventListener('click', () => {
  const date = adjacentDate(-1);
  if (date) selectDate(date);
});
dateNext.addEventListener('click', () => {
  const date = adjacentDate(1);
  if (date) selectDate(date);
});
breaksList.addEventListener('change', async event => {
  if (!event.target.matches('input')) return;
  try { await saveBreakInput(event.target); }
  catch (error) {
    toast.textContent = `Не удалось сохранить перерыв: ${error.message}`;
    toast.hidden = false;
  }
});
breaksList.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.matches('input')) event.target.blur();
});
workspaces.addEventListener('click', async event => {
  const button = event.target.closest('.workstation-toggle');
  if (!button || button.disabled) return;
  try { await toggleWorkstation(button); }
  catch (error) {
    button.disabled = false;
    toast.textContent = `Не удалось изменить рабочее место: ${error.message}`;
    toast.hidden = false;
  }
});
(async () => {
  try {
    await loadDates();
    await Promise.all([refresh(), loadBreaks()]);
  } catch (error) {
    sync.className = 'sync error';
    sync.querySelector('span').textContent = 'Нет синхронизации';
    toast.textContent = `Не удалось запустить панель: ${error.message}`;
    toast.hidden = false;
  }
})();
setInterval(() => {
  if (selectedDate === todayDate) refresh();
},5000);
clockTimer = setInterval(tick,1000);