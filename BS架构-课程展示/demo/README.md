# 迷你教务系统：B/S 架构演示 DEMO

只用 Python 标准库写成，不需要 `pip install`。一共 4 个文件，正好对应三层架构：

| 文件 | 所在层 | 作用 |
|---|---|---|
| `web/index.html`、`web/style.css`、`web/app.js` | 表示层（浏览器） | 页面结构、样式、交互（用 `fetch` 发 HTTP 请求） |
| `server.py` | 业务逻辑层（服务器） | 路由、登录与会话（Cookie + Session）、查成绩、算绩点 |
| `scores.db`（首次运行自动生成） | 数据层（数据库） | SQLite 成绩库，所有 SQL 都是参数化查询 |

## 运行

```bash
cd demo
python server.py
```

浏览器打开 <http://localhost:8000>。演示账号：`2023001 / 123456`（张三）、`2023002 / 123456`（李四，有一门不及格）。

- 端口被占用：`python server.py 8080`
- 手机访问：手机和电脑连同一个 Wi-Fi，打开启动时打印的“手机访问”地址。Windows 第一次运行如果弹出防火墙提示，选“允许”。
- 需要 Python 3.7 及以上版本。

## 课堂现场演示（约 1 分钟）

1. 终端运行 `python server.py`，让大家看到“已启动”的提示。
2. 浏览器打开 `localhost:8000`，指着右侧“教学面板”说明：打开一个页面，浏览器已经发了 HTML、CSS、JS 等多个请求。
3. 点“登录”：面板多出 `POST /api/login`，说明服务器用 `Set-Cookie` 发回了“号码牌”。
4. 点“查询成绩”：面板多出 `GET /api/scores`，浏览器自动带上 Cookie，成绩表出现。同时终端打印出一行 `GET /api/scores → 200（会话：2023001）`，说明请求确实到了服务器。
5. （可选）按 F12 打开 Network，点开 `/api/scores`，展示请求头里的 `Cookie` 和响应里的 JSON。
6. （可选）用手机打开局域网地址，说明 B/S“零安装、跨平台”。
