const DEFAULT_BASE_URL = 'https://line.copy.spb.ru/operator/1/';

export function parseSetCookie(value = '') {
  return value.split(';', 1)[0].trim();
}

export function makeFormBody(values) {
  return new URLSearchParams(values).toString();
}

function cookiesFromHeaders(headers) {
  const values = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : [headers.get('set-cookie')].filter(Boolean);
  return values.map(parseSetCookie).filter(Boolean).join('; ');
}

export class OqClient {
  constructor({ baseUrl = DEFAULT_BASE_URL, password, fetchImpl = fetch } = {}) {
    this.baseUrl = new URL(baseUrl);
    this.password = password;
    this.fetch = fetchImpl;
    this.cookie = '';
  }

  async request(path, values = {}) {
    const response = await this.fetch(new URL(path, this.baseUrl), {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'accept': 'application/json,text/plain,*/*',
        ...(this.cookie ? { cookie: this.cookie } : {})
      },
      body: makeFormBody(values)
    });
    const receivedCookies = cookiesFromHeaders(response.headers);
    if (receivedCookies) this.cookie = receivedCookies;
    const text = await response.text();
    return { response, text };
  }

  async login() {
    if (!this.password) throw new Error('Не задан OQ_PASSWORD');
    const { response, text } = await this.request('login/', { oq_pass: this.password, ajax: 'y' });
    if (!response.ok || text.trim() !== 'y') throw new Error('Сайт электронной очереди отклонил пароль');
  }

  async json(path, values) {
    let result = await this.request(path, values);
    if (result.response.status === 401 || result.text.includes('class="auth"')) {
      await this.login();
      result = await this.request(path, values);
    }
    if (!result.response.ok) throw new Error(`OQ API: HTTP ${result.response.status}`);
    let payload;
    try { payload = JSON.parse(result.text); }
    catch { throw new Error('OQ API вернул некорректный JSON'); }
    if (payload.error) throw new Error(`OQ API: ${payload.error}`);
    return payload.data || [];
  }

  async loadSnapshot() {
    if (!this.cookie) await this.login();
    const [closed, process, waiting] = await Promise.all([
      this.json('getUserList/', { _status: 'closed', ajax: 'y' }),
      this.json('getUserList/', { _status: 'process', ajax: 'y' }),
      this.json('getUserList/', { _status: 'new', ajax: 'y' })
    ]);
    return { closed, process, waiting };
  }
}
