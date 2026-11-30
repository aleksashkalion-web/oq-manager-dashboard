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
const minuteMapDrawer = document.querySelector('#minute-map-drawer');
const minuteMapToggle = document.querySelector('#minute-map-toggle');
const minuteMapPanel = document.querySelector('#minute-map-panel');
const minuteMapToggleTotal = document.querySelector('#minute-map-toggle-total');
const minuteMapChart = document.querySelector('#minute-map-chart');
const minuteMapScroll = document.querySelector('#minute-map-scroll');
const minuteMapCanvas = document.querySelector('#minute-map-canvas');
const minuteMapRulerScroll = document.querySelector('#minute-map-ruler-scroll');
const minuteMapRuler = document.querySelector('#minute-map-ruler');
const minuteMapLabelsScroll = document.querySelector('#minute-map-labels-scroll');
const minuteMapLabels = document.querySelector('#minute-map-labels');
const minuteMapTooltip = document.querySelector('#minute-map-tooltip');
const minuteMapUnavailable = document.querySelector('#minute-map-unavailable');
const timelineWorkstationFilter = document.querySelector('#timeline-workstation-filter');
const timelineNowButton = document.querySelector('#timeline-now-button');
const timelineZoomButtons = [...document.querySelectorAll('[data-timeline-zoom]')];
let latestData = null;
let selectedDate = null;
let todayDate = null;
let availableDates = [];
let clockTimer;
let minuteMapOpenedOnce = false;
let timelineRows = [];
let timelineZoom = 'fit';
let timelineWorkstation = 'all';
let timelineCanvasWidth = 1680;
const collapsedTimelineWorkstations = new Set();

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

async function selectDate(date){
  if (!date || date > todayDate) return;
  selectedDate = date;
  minuteMapOpenedOnce = false;
  const url = new URL(location.href);
  if (date === todayDate) url.searchParams.delete('date');
  else url.searchParams.set('date', date);
  history.replaceState({}, '', url);
  updateDateControls();
  await refresh();
}

function adjacentDate(direction){
  const dates = [...availableDates].sort();
  return direction < 0
    ? dates.filter(date => date < selectedDate).at(-1)
    : dates.find(date => date > selectedDate);
}

function minuteLabel(index){
  const hour = 8 + Math.floor(index / 60);
  const minute = index % 60;
  return `${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
}

function timelineTime(seconds){
  const safe = Math.max(0, Math.min(14 * 3600, Math.floor(Number(seconds) || 0)));
  const hour = 8 + Math.floor(safe / 3600);
  const minute = Math.floor(safe % 3600 / 60);
  const second = safe % 60;
  return `${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}:${String(second).padStart(2,'0')}`;
}

function clientWord(count){
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'клиент';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'клиента';
  return 'клиентов';
}

const TIMELINE_GROUP_HEIGHT = 24;
const TIMELINE_CLIENT_HEIGHT = 20;

function secondsToTimelineX(seconds){
  return Math.max(0, Math.min(timelineCanvasWidth, Number(seconds) / (14 * 3600) * timelineCanvasWidth));
}

function hasMinuteMap(data){
  return Array.isArray(data?.totals?.minuteTraffic)
    && data.totals.minuteTraffic.length === 840
    && data.workstations.every(card => Array.isArray(card.clientTimeline));
}

function buildTimelineRows(data){
  const rows = [];
  let y = 0;
  data.workstations.filter(card => timelineWorkstation === 'all' || String(card.position) === timelineWorkstation).forEach(card => {
    const collapsed = collapsedTimelineWorkstations.has(card.position);
    rows.push({ type:'group', position:card.position, count:card.clientTimeline.length, collapsed, y, height:TIMELINE_GROUP_HEIGHT });
    y += TIMELINE_GROUP_HEIGHT;
    if (collapsed) return;
    card.clientTimeline.forEach(client => {
      rows.push({ type:'client', position:card.position, client, y, height:TIMELINE_CLIENT_HEIGHT });
      y += TIMELINE_CLIENT_HEIGHT;
    });
  });
  return { rows, height:Math.max(224, y) };
}

function drawTimelineRuler(){
  const context = minuteMapRuler.getContext('2d');
  context.clearRect(0,0,minuteMapRuler.width,minuteMapRuler.height);
  context.fillStyle = '#111318'; context.fillRect(0,0,minuteMapRuler.width,minuteMapRuler.height);
  context.font = '500 8px Inter, sans-serif';
  for (let hourIndex=0; hourIndex<14; hourIndex+=1) {
    const x = hourIndex * timelineCanvasWidth / 14;
    context.strokeStyle='rgba(255,255,255,.16)'; context.beginPath(); context.moveTo(x+.5,16); context.lineTo(x+.5,24); context.stroke();
    context.fillStyle='#9ba1ad'; context.fillText(`${String(hourIndex+8).padStart(2,'0')}`,x+5,12);
  }
  context.fillStyle='#9ba1ad'; context.fillText('22',timelineCanvasWidth-15,12);
  if (selectedDate === todayDate) {
    const parts=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:'Europe/Moscow'}).formatToParts(new Date());
    const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
    const seconds=(Number(values.hour)-8)*3600+Number(values.minute)*60+Number(values.second);
    if (seconds>=0&&seconds<14*3600) { const x=secondsToTimelineX(seconds)+.5; context.strokeStyle='#72a7ff'; context.lineWidth=2; context.beginPath(); context.moveTo(x,0); context.lineTo(x,24); context.stroke(); context.lineWidth=1; }
  }
}

function drawMinuteMap(data){
  if (!hasMinuteMap(data)) return;
  timelineCanvasWidth = timelineZoom === 'fit' ? Math.max(560, minuteMapScroll.clientWidth) : 1680;
  const built = buildTimelineRows(data);
  timelineRows = built.rows;
  minuteMapCanvas.width = timelineCanvasWidth;
  minuteMapCanvas.height = built.height;
  minuteMapCanvas.style.width = `${timelineCanvasWidth}px`;
  minuteMapCanvas.style.height = `${built.height}px`;
  minuteMapRuler.width = timelineCanvasWidth;
  minuteMapRuler.style.width = `${timelineCanvasWidth}px`;
  minuteMapLabels.style.height = `${built.height}px`;
  minuteMapLabels.innerHTML = '';
  timelineRows.forEach(row => {
    const label = document.createElement('div');
    label.className = `timeline-label ${row.type}`;
    label.style.height = `${row.height}px`;
    if (row.type === 'group') {
      label.dataset.position = row.position;
      label.textContent = `${row.collapsed ? '▸' : '▾'} Место ${row.position} · ${row.count}`;
    }
    else label.textContent = row.client.Title;
    minuteMapLabels.appendChild(label);
  });

  drawTimelineRuler();
  const context = minuteMapCanvas.getContext('2d');
  context.clearRect(0,0,minuteMapCanvas.width,minuteMapCanvas.height);
  context.fillStyle='#0d0f13'; context.fillRect(0,0,minuteMapCanvas.width,minuteMapCanvas.height);
  for (let hourIndex=0; hourIndex<14; hourIndex+=1) {
    const hourWidth=timelineCanvasWidth/14;
    const x=hourIndex*hourWidth;
    context.fillStyle=hourIndex%2?'rgba(255,255,255,.009)':'rgba(113,112,255,.018)'; context.fillRect(x,0,hourWidth,built.height);
    context.strokeStyle='rgba(255,255,255,.13)'; context.beginPath(); context.moveTo(x+.5,0); context.lineTo(x+.5,built.height); context.stroke();
    if (timelineZoom === 'detail') { context.strokeStyle='rgba(255,255,255,.04)'; context.beginPath(); context.moveTo(x+hourWidth/2+.5,0); context.lineTo(x+hourWidth/2+.5,built.height); context.stroke(); }
  }

  timelineRows.forEach((row,rowIndex) => {
    if (row.type === 'group') {
      context.fillStyle='rgba(113,112,255,.1)'; context.fillRect(0,row.y,timelineCanvasWidth,row.height);
      context.strokeStyle='rgba(113,112,255,.2)'; context.beginPath(); context.moveTo(0,row.y+row.height-.5); context.lineTo(timelineCanvasWidth,row.y+row.height-.5); context.stroke();
      return;
    }
    const {client}=row;
    context.fillStyle=rowIndex%2?'rgba(255,255,255,.018)':'rgba(255,255,255,.005)'; context.fillRect(0,row.y,timelineCanvasWidth,row.height);
    const y=row.y+5; const height=10;
    const waitX=secondsToTimelineX(client.waitStartSeconds);
    const serviceX=secondsToTimelineX(client.serviceStartSeconds);
    const endX=secondsToTimelineX(client.serviceEndSeconds);
    if (serviceX>waitX) { context.fillStyle='#f2c94c'; context.fillRect(waitX,y,Math.max(3,serviceX-waitX),height); }
    if (endX>=serviceX) { context.fillStyle=client.status==='process'?'#48dc8e':'#6fcf67'; context.fillRect(serviceX,y,Math.max(3,endX-serviceX),height); }
    if (client.status==='process') { context.fillStyle='#b7ffd6'; context.fillRect(Math.max(serviceX,endX-1),y,2,height); }
  });

  if (!data.isHistorical && selectedDate===todayDate) {
    const parts=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:'Europe/Moscow'}).formatToParts(new Date());
    const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
    const seconds=(Number(values.hour)-8)*3600+Number(values.minute)*60+Number(values.second);
    if (seconds>=0&&seconds<14*3600) { const x=secondsToTimelineX(seconds)+.5; context.strokeStyle='#72a7ff'; context.lineWidth=2; context.beginPath(); context.moveTo(x,0); context.lineTo(x,built.height); context.stroke(); context.lineWidth=1; }
  }
}

function updateMinuteMap(data){
  if (!hasMinuteMap(data)) {
    minuteMapToggleTotal.textContent = 'нет данных';
    minuteMapChart.hidden = true;
    minuteMapUnavailable.hidden = false;
    return;
  }
  const total = data.workstations.reduce((sum, card) => sum + card.clientTimeline.length, 0);
  minuteMapToggleTotal.textContent = `${total} ${clientWord(total)}`;
  data.workstations.forEach(card => {
    const option = timelineWorkstationFilter.querySelector(`option[value="${card.position}"]`);
    if (option) option.textContent = `Место ${card.position} · ${card.clientTimeline.length}`;
  });
  minuteMapChart.hidden = false;
  minuteMapUnavailable.hidden = true;
  if (minuteMapDrawer.classList.contains('expanded')) drawMinuteMap(data);
}

function focusMinuteMap(){
  if (!latestData || !hasMinuteMap(latestData)) return;
  let minute = latestData.totals.minuteTraffic.indexOf(Math.max(...latestData.totals.minuteTraffic));
  if (!latestData.isHistorical && selectedDate === todayDate) {
    const parts = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Europe/Moscow'}).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    minute = Math.max(0, Math.min(839, (Number(values.hour) - 8) * 60 + Number(values.minute)));
  }
  if (timelineZoom === 'fit') {
    minuteMapScroll.scrollLeft = 0;
    return;
  }
  minuteMapScroll.scrollLeft = Math.max(0, secondsToTimelineX(minute * 60) - minuteMapScroll.clientWidth / 2);
  minuteMapRulerScroll.scrollLeft = minuteMapScroll.scrollLeft;
}

function setMinuteMapExpanded(expanded){
  minuteMapDrawer.classList.toggle('expanded', expanded);
  minuteMapToggle.setAttribute('aria-expanded', String(expanded));
  minuteMapPanel.hidden = !expanded;
  minuteMapTooltip.hidden = true;
  if (expanded && latestData) {
    drawMinuteMap(latestData);
    if (!minuteMapOpenedOnce) requestAnimationFrame(focusMinuteMap);
    minuteMapOpenedOnce = true;
  }
}

function renderSummary(data){
  const cards = [
    ['ВОО', `${data.totals.waitUnder3Minutes?.percent ?? 0}%`],
    ['< 5 мин', data.totals.waitBuckets?.under5Minutes ?? 0],
    ['5-10 мин', data.totals.waitBuckets?.fiveToTenMinutes ?? 0],
    ['> 10 мин', data.totals.waitBuckets?.tenMinutesOrMore ?? 0],
    ['Принято O', data.totals.counts.O],
    ['Принято P', data.totals.counts.P]
  ];
  summary.innerHTML = cards.map(([label,value]) => `<div class="summary-card"><span>${label}</span><strong>${value}</strong></div>`).join('');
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
    const busy = card.status === 'busy';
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
    const current = busy ? `
      <div class="current">
        <div><div class="current-ticket">${card.current.Title}</div><small>ожидал ${duration(card.current.TimeWait)}</small></div>
        <div class="timer" data-start="${card.current.TimeStart}" data-base="${card.current.elapsedSeconds}">${duration(card.current.elapsedSeconds)}<small> в работе</small></div>
      </div>` : `<div class="current"><span class="idle-text">Нет активного талона</span></div>`;
    return `<article class="workspace ${busy ? 'busy' : ''} ${overdue ? 'overdue' : ''}" data-position="${card.position}">
      <div class="workspace-head">
        <div class="workspace-kpis">
          <div class="workspace-title"><span class="workspace-number" aria-label="Рабочее место ${card.position}">${card.position}</span></div>
          <div class="accepted-share" title="Доля принятых талонов рабочего места от общего количества"><span>Доля</span><strong>${card.acceptedSharePercent ?? 0}%</strong></div>
        </div>
        <span class="status-pill"><i></i>${busy ? 'занято' : 'свободно'}</span>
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
  updateMinuteMap(data);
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
minuteMapToggle.addEventListener('click', () => {
  setMinuteMapExpanded(!minuteMapDrawer.classList.contains('expanded'));
});
timelineWorkstationFilter.addEventListener('change', () => {
  timelineWorkstation = timelineWorkstationFilter.value;
  if (timelineWorkstation !== 'all') collapsedTimelineWorkstations.delete(Number(timelineWorkstation));
  minuteMapScroll.scrollTop = 0;
  if (latestData) drawMinuteMap(latestData);
});
timelineZoomButtons.forEach(button => button.addEventListener('click', () => {
  timelineZoom = button.dataset.timelineZoom;
  timelineZoomButtons.forEach(item => item.classList.toggle('active', item === button));
  if (latestData) drawMinuteMap(latestData);
  if (timelineZoom === 'detail') focusMinuteMap();
  else minuteMapScroll.scrollLeft = 0;
}));
timelineNowButton.addEventListener('click', () => {
  timelineZoom = 'detail';
  timelineZoomButtons.forEach(item => item.classList.toggle('active', item.dataset.timelineZoom === 'detail'));
  if (latestData) drawMinuteMap(latestData);
  focusMinuteMap();
});
minuteMapLabels.addEventListener('click', event => {
  const group = event.target.closest('.timeline-label.group');
  if (!group) return;
  const position = Number(group.dataset.position);
  if (collapsedTimelineWorkstations.has(position)) collapsedTimelineWorkstations.delete(position);
  else collapsedTimelineWorkstations.add(position);
  if (latestData) drawMinuteMap(latestData);
});
minuteMapScroll.addEventListener('scroll', () => {
  minuteMapRulerScroll.scrollLeft = minuteMapScroll.scrollLeft;
  minuteMapLabelsScroll.scrollTop = minuteMapScroll.scrollTop;
  minuteMapTooltip.hidden = true;
});
minuteMapCanvas.addEventListener('mousemove', event => {
  if (!latestData || !hasMinuteMap(latestData)) return;
  const row = timelineRows.find(item => event.offsetY >= item.y && event.offsetY < item.y + item.height);
  if (!row || row.type !== 'client') {
    minuteMapTooltip.hidden = true;
    return;
  }
  const minute = Math.max(0, Math.min(839, Math.floor(event.offsetX / timelineCanvasWidth * 840)));
  const client = row.client;
  minuteMapTooltip.innerHTML = `<strong>${client.Title} · Место ${row.position}</strong><span>Курсор: ${minuteLabel(minute)}</span><span>Ожидание: ${timelineTime(client.waitStartSeconds)}–${timelineTime(client.serviceStartSeconds)} · ${duration(client.serviceStartSeconds-client.waitStartSeconds)}</span><span>Работа: ${timelineTime(client.serviceStartSeconds)}–${timelineTime(client.serviceEndSeconds)} · ${duration(client.serviceEndSeconds-client.serviceStartSeconds)}</span><span>${client.status === 'process' ? 'Статус: в работе' : 'Статус: завершён'}</span>`;
  const chartRect = minuteMapChart.getBoundingClientRect();
  minuteMapTooltip.style.left = `${Math.min(chartRect.width - 205, Math.max(74, event.clientX - chartRect.left + 10))}px`;
  minuteMapTooltip.style.top = `${Math.max(28, event.clientY - chartRect.top - 62)}px`;
  minuteMapTooltip.hidden = false;
});
minuteMapCanvas.addEventListener('mouseleave', () => { minuteMapTooltip.hidden = true; });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && minuteMapDrawer.classList.contains('expanded')) setMinuteMapExpanded(false);
});

(async () => {
  try {
    await loadDates();
    await refresh();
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
