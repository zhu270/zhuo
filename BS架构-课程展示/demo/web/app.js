// 表示层 · 行为（JavaScript）：响应用户操作 → 向服务器发 HTTP 请求 → 把返回的数据画到页面上
const $ = (sel) => document.querySelector(sel);

// —— 教学面板：把每一次 HTTP 请求列出来（用 textContent 写入，避免 XSS）——
const NOTES = {
  '/api/me': '凭 Cookie 问服务器：我登录了吗？',
  '/api/login': '提交学号密码 → 响应头带 Set-Cookie',
  '/api/scores': '浏览器自动带上 Cookie → 返回成绩 JSON',
  '/api/logout': '服务器销毁会话',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function logRequest(method, url, status, ms, note) {
  const li = el('li');
  li.append(
    el('span', `method ${method}`, method),
    el('code', '', url),
    el('span', `status s${String(status)[0]}`, status),
    el('span', 'ms', `${ms} ms`),
  );
  if (note) li.append(el('span', 'detail', note));
  $('#log').append(li);
}

// 打开页面时，浏览器已经自动发出了好几个请求：HTML、CSS、JS……
function logPageLoad() {
  const entries = [
    ...performance.getEntriesByType('navigation'),
    ...performance.getEntriesByType('resource').filter((e) => !e.name.includes('/api/')),
  ];
  for (const e of entries) {
    const path = new URL(e.name).pathname;
    const kind = path.endsWith('.css') ? '样式表 CSS' : path.endsWith('.js') ? '脚本 JS'
      : path.endsWith('.svg') ? '网站图标' : '页面骨架 HTML';
    logRequest('GET', path, e.responseStatus || 200, Math.round(e.responseEnd - e.startTime), kind);
  }
}

// 统一的请求函数：fetch = 浏览器发 HTTP 请求的 API
async function api(method, url, body) {
  const t0 = performance.now();
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  logRequest(method, url, res.status, Math.round(performance.now() - t0), NOTES[url]);
  return { ok: res.ok, data };
}

function showLoggedIn(user) {
  $('#login').hidden = true;
  $('#scores').hidden = false;
  $('#userbox').hidden = false;
  $('#hello').textContent = `${user.name}（${user.id}），你好`;
}

function showLoggedOut() {
  $('#login').hidden = false;
  $('#scores').hidden = true;
  $('#userbox').hidden = true;
  $('#summary').replaceChildren();
  $('#tbody').replaceChildren(emptyRow());
}

function emptyRow() {
  const tr = el('tr');
  const td = el('td', 'empty', '点击“查询成绩”，浏览器会向服务器发送一个 HTTP 请求');
  td.colSpan = 4;
  tr.append(td);
  return tr;
}

function renderScores(data) {
  const rows = data.courses.map((c) => {
    const tr = el('tr');
    tr.append(
      el('td', '', c.course),
      el('td', '', c.credit),
      el('td', c.score < 60 ? 'fail' : '', c.score),
      el('td', '', c.gp.toFixed(1)),
    );
    return tr;
  });
  $('#tbody').replaceChildren(...rows);
  const item = (label, value) => {
    const span = el('span', '', label);
    span.append(el('b', '', value));
    return span;
  };
  $('#summary').replaceChildren(
    item('总学分', data.credits),
    item('加权平均分', data.avg),
    item('平均绩点', data.gpa.toFixed(2)),
  );
}

$('#loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();                       // 不让表单整页刷新，改用 fetch 局部更新（AJAX）
  const form = new FormData(event.target);
  const { ok, data } = await api('POST', '/api/login', {
    id: form.get('id'),
    password: form.get('password'),
  });
  $('#loginMsg').textContent = ok ? '' : data.error;
  if (ok) showLoggedIn(data);
});

$('#query').addEventListener('click', async () => {
  const { ok, data } = await api('GET', '/api/scores');
  if (ok) renderScores(data);
  else showLoggedOut();
});

$('#logout').addEventListener('click', async () => {
  await api('POST', '/api/logout');
  showLoggedOut();
});

// 页面加载完：先列出已发生的请求，再问服务器“我是否已登录”
window.addEventListener('load', async () => {
  logPageLoad();
  const { ok, data } = await api('GET', '/api/me');
  if (ok) showLoggedIn(data);
});
