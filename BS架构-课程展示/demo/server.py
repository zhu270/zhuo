#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
迷你教务系统 —— 浏览器-服务器（B/S）架构教学演示

  表示层（浏览器）  web/index.html + web/style.css + web/app.js
  业务逻辑层（服务器）本文件 server.py：处理登录、查成绩、退出
  数据层（数据库）  scores.db：SQLite 数据库，首次运行时自动创建

运行：python server.py          （只用 Python 标准库，无需安装任何第三方包）
访问：浏览器打开 http://localhost:8000
手机：连接同一个 Wi-Fi，打开启动时打印的“局域网地址”
演示账号：2023001 / 123456（张三）    2023002 / 123456（李四）
"""
import hashlib
import json
import secrets
import socket
import sqlite3
import sys
import time
from http import cookies
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
WEB_DIR = BASE_DIR / "web"          # 表示层文件：被浏览器下载到用户电脑上运行
DB_PATH = BASE_DIR / "scores.db"    # 数据层：成绩数据库
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000

# 会话表：SESSIONID -> 学号。HTTP 本身是“无状态”的，服务器靠这张表记住“谁已登录”
SESSIONS = {}


# ─────────────────────────── 数据层：建表 + 写入演示数据 ───────────────────────────
def hash_password(password, salt):
    """密码不存明文：加盐哈希后再存进数据库"""
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000).hex()


def init_db():
    con = sqlite3.connect(DB_PATH)
    con.executescript("""
        CREATE TABLE IF NOT EXISTS students(
            id TEXT PRIMARY KEY, name TEXT, salt TEXT, pwd_hash TEXT);
        CREATE TABLE IF NOT EXISTS scores(
            student_id TEXT, course TEXT, credit REAL, score INTEGER);
    """)
    if con.execute("SELECT COUNT(*) FROM students").fetchone()[0] == 0:
        for sid, name in [("2023001", "张三"), ("2023002", "李四")]:
            salt = secrets.token_hex(8)
            con.execute("INSERT INTO students VALUES (?, ?, ?, ?)",
                        (sid, name, salt, hash_password("123456", salt)))
        con.executemany("INSERT INTO scores VALUES (?, ?, ?, ?)", [
            ("2023001", "高等数学（上）", 5, 92), ("2023001", "程序设计基础", 4, 95),
            ("2023001", "大学物理（上）", 4, 88), ("2023001", "线性代数", 3, 78),
            ("2023001", "大学英语（一）", 3, 85), ("2023001", "中国近现代史纲要", 3, 90),
            ("2023001", "体育（一）", 1, 83),
            ("2023002", "高等数学（上）", 5, 58), ("2023002", "程序设计基础", 4, 81),
            ("2023002", "大学物理（上）", 4, 73), ("2023002", "线性代数", 3, 66),
            ("2023002", "大学英语（一）", 3, 90), ("2023002", "中国近现代史纲要", 3, 87),
            ("2023002", "体育（一）", 1, 95),
        ])
    con.commit()
    con.close()


def query(sql, params=()):
    """所有 SQL 都用“参数化查询”（? 占位符），从根上杜绝 SQL 注入"""
    con = sqlite3.connect(DB_PATH)
    try:
        return con.execute(sql, params).fetchall()
    finally:
        con.close()


# ─────────────────────────── 业务逻辑层：处理 HTTP 请求 ───────────────────────────
def grade_point(score):
    """演示用绩点算法：绩点 = 成绩 / 10 - 5（不及格记 0）"""
    return round(score / 10 - 5, 1) if score >= 60 else 0.0


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"        # 支持持久连接（keep-alive），与真实网站一致

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    # —— 路由：看“方法 + 路径”，决定由哪段代码处理 ——
    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/me":
            return self.api_me()
        if path == "/api/scores":
            return self.api_scores()
        if path.startswith("/api/"):
            return self.send_json(404, {"error": "接口不存在"})
        return super().do_GET()          # 其余路径：返回 web/ 下的静态文件（HTML/CSS/JS）

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/login":
            return self.api_login()
        if path == "/api/logout":
            return self.api_logout()
        return self.send_json(404, {"error": "接口不存在"})

    # —— 登录：核对学号密码 → 创建会话 → 用 Set-Cookie 把“号码牌”发给浏览器 ——
    def api_login(self):
        body = self.read_json()
        sid, pwd = str(body.get("id", "")), str(body.get("password", ""))
        rows = query("SELECT name, salt, pwd_hash FROM students WHERE id = ?", (sid,))
        if not rows or hash_password(pwd, rows[0][1]) != rows[0][2]:
            return self.send_json(401, {"error": "学号或密码错误"})
        token = secrets.token_hex(16)
        SESSIONS[token] = sid
        cookie = f"SESSIONID={token}; Path=/; HttpOnly; SameSite=Lax"
        self.send_json(200, {"id": sid, "name": rows[0][0]}, {"Set-Cookie": cookie})

    def api_logout(self):
        SESSIONS.pop(self.session_token(), None)
        self.send_json(200, {"ok": True}, {"Set-Cookie": "SESSIONID=; Path=/; Max-Age=0"})

    def api_me(self):
        sid = self.current_user()
        if not sid:
            return self.send_json(401, {"error": "未登录"})
        name = query("SELECT name FROM students WHERE id = ?", (sid,))[0][0]
        self.send_json(200, {"id": sid, "name": name})

    # —— 查成绩：凭 Cookie 认人 → 查数据库 → 计算绩点 → 返回 JSON ——
    def api_scores(self):
        sid = self.current_user()
        if not sid:
            return self.send_json(401, {"error": "请先登录"})
        rows = query("SELECT course, credit, score FROM scores WHERE student_id = ?", (sid,))
        courses = [{"course": c, "credit": cr, "score": s, "gp": grade_point(s)}
                   for c, cr, s in rows]
        credits = sum(c["credit"] for c in courses)
        gpa = sum(c["credit"] * c["gp"] for c in courses) / credits if credits else 0
        avg = sum(c["credit"] * c["score"] for c in courses) / credits if credits else 0
        self.send_json(200, {"id": sid, "courses": courses, "credits": credits,
                             "avg": round(avg, 1), "gpa": round(gpa, 2)})

    # —— 小工具 ——
    def session_token(self):
        jar = cookies.SimpleCookie(self.headers.get("Cookie", ""))
        return jar["SESSIONID"].value if "SESSIONID" in jar else ""

    def current_user(self):
        return SESSIONS.get(self.session_token())

    def read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        try:
            return json.loads(self.rfile.read(length) or b"{}")
        except ValueError:
            return {}

    def send_json(self, status, data, extra_headers=None):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def log_request(self, code="-", size="-"):
        # 终端里实时打印每一次“请求 → 响应”，方便现场演示
        code = getattr(code, "value", code)
        user = self.current_user() if getattr(self, "headers", None) else None
        who = f"  （会话：{user}）" if user else ""
        method, path = getattr(self, "command", None) or "?", getattr(self, "path", "")
        print(f"[{time.strftime('%H:%M:%S')}] {self.client_address[0]:<15} "
              f"{method:<4} {path:<16} → {code}{who}", flush=True)


def lan_ip():
    """找出本机在局域网里的 IP（UDP connect 不会真的发包）"""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


if __name__ == "__main__":
    init_db()
    try:
        server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    except OSError:
        sys.exit(f"端口 {PORT} 被占用，可换一个端口运行：python server.py 8080")
    print("迷你教务系统已启动（B/S 架构演示）")
    print(f"  本机访问：  http://localhost:{PORT}")
    print(f"  手机访问：  http://{lan_ip()}:{PORT}   （需连同一个 Wi-Fi）")
    print("  演示账号：  2023001 / 123456      按 Ctrl+C 停止\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务器已停止")
