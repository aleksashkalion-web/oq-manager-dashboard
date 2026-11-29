(() => {
  function parseSiteDate(value, timezoneOffsetMinutes = 180) {
    if (!value || String(value).startsWith('0000-00-00')) return null;
    const iso = String(value).replace(' ', 'T');
    const utcMs = Date.parse(`${iso}Z`) - timezoneOffsetMinutes * 60_000;
    return Number.isNaN(utcMs) ? null : new Date(utcMs);
  }

  function elapsedSeconds(timeStart, now = new Date(), timezoneOffsetMinutes = 180) {
    const startedAt = parseSiteDate(timeStart, timezoneOffsetMinutes);
    return startedAt ? Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 1000)) : null;
  }

  function shouldNotify(ticket, now = new Date(), notifiedIds = new Set(), timezoneOffsetMinutes = 180) {
    if (!ticket || ticket.Status !== 'process' || notifiedIds.has(String(ticket.ID))) return false;
    const elapsed = elapsedSeconds(ticket.TimeStart, now, timezoneOffsetMinutes);
    return elapsed !== null && elapsed >= 120;
  }

  globalThis.OqReminderCore = { parseSiteDate, elapsedSeconds, shouldNotify };
})();
