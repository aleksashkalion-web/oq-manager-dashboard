const REMINDER_TEXT = 'Незабудь закрыть талон';
const CHECK_INTERVAL_MS = 5000;
const STORAGE_PREFIX = 'oq-close-reminders-';
const { shouldNotify } = globalThis.OqReminderCore;

function dateKey() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${STORAGE_PREFIX}${values.year}-${values.month}-${values.day}`;
}

function readNotifiedIds() {
  try { return new Set(JSON.parse(localStorage.getItem(dateKey()) || '[]').map(String)); }
  catch { return new Set(); }
}

function saveNotifiedIds(ids) {
  localStorage.setItem(dateKey(), JSON.stringify([...ids]));
}

async function postJson(path, values = {}) {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams(values)
  });
  const text = await response.text();
  if (!response.ok || text.includes('class="auth"')) throw new Error('Требуется вход в электронную очередь');
  return JSON.parse(text);
}

async function currentPosition() {
  const settings = await postJson('getInfoblock/jssettings/');
  return Number(settings.position || 0);
}

async function activeTicketForPosition(position) {
  const payload = await postJson('getUserList/', { _status: 'process', ajax: 'y' });
  return (payload.data || []).find(ticket => Number(ticket.Position) === position) || null;
}

function showToast(ticket) {
  document.querySelector('#oq-close-reminder-toast')?.remove();
  const toast = document.createElement('aside');
  toast.id = 'oq-close-reminder-toast';
  toast.setAttribute('role', 'alert');
  toast.innerHTML = `
    <button type="button" aria-label="Закрыть">×</button>
    <strong>${REMINDER_TEXT}</strong>
    <span>${ticket.Title || 'Талон'} находится в работе больше 2 минут</span>
  `;
  Object.assign(toast.style, {
    position: 'fixed', right: '24px', top: '24px', zIndex: '2147483647',
    width: '330px', padding: '20px 44px 20px 20px', borderRadius: '14px',
    border: '2px solid #ff334d', background: '#171012', color: '#ffffff',
    boxShadow: '0 18px 60px rgba(0,0,0,.55), 0 0 28px rgba(255,51,77,.28)',
    fontFamily: 'Roboto, Arial, sans-serif'
  });
  const strong = toast.querySelector('strong');
  Object.assign(strong.style, { display: 'block', fontSize: '20px', lineHeight: '1.25', marginBottom: '7px' });
  const span = toast.querySelector('span');
  Object.assign(span.style, { display: 'block', color: '#c9c9cf', fontSize: '13px' });
  const button = toast.querySelector('button');
  Object.assign(button.style, {
    position: 'absolute', right: '12px', top: '10px', border: '0', background: 'transparent',
    color: '#aaa', fontSize: '25px', cursor: 'pointer'
  });
  button.addEventListener('click', () => toast.remove());
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 15000);
}

function showBrowserNotification(ticket) {
  try {
    chrome.runtime.sendMessage({
      type: 'oq-ticket-reminder',
      title: REMINDER_TEXT,
      message: `${ticket.Title || 'Талон'} находится в работе больше 2 минут`
    });
  } catch { /* The in-page alert is the guaranteed fallback. */ }
}

let checking = false;
async function checkTicket() {
  if (checking) return;
  checking = true;
  try {
    const position = await currentPosition();
    if (position < 1 || position > 9) return;
    const ticket = await activeTicketForPosition(position);
    const notifiedIds = readNotifiedIds();
    if (shouldNotify(ticket, new Date(), notifiedIds, 180)) {
      notifiedIds.add(String(ticket.ID));
      saveNotifiedIds(notifiedIds);
      showToast(ticket);
      showBrowserNotification(ticket);
    }
  } catch (error) {
    console.debug('[OQ reminder]', error.message);
  } finally {
    checking = false;
  }
}

checkTicket();
setInterval(checkTicket, CHECK_INTERVAL_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkTicket(); });
