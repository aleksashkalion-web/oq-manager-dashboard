chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'oq-ticket-reminder') return;
  chrome.notifications.create(`oq-ticket-${Date.now()}`, {
    type: 'basic',
    iconUrl: 'icons/icon-128.png',
    title: message.title || 'OQ',
    message: message.message || 'Незабудь закрыть талон',
    priority: 2,
    requireInteraction: true
  });
});

chrome.notifications.onClicked.addListener(() => {
  chrome.tabs.query({ url: 'https://line.copy.spb.ru/operator/1/*' }, tabs => {
    if (tabs[0]) chrome.tabs.update(tabs[0].id, { active: true });
    else chrome.tabs.create({ url: 'https://line.copy.spb.ru/operator/1/' });
  });
});
