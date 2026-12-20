"""Run from product with python mock/server.py. Local synthetic H5 demo only."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from socketserver import TCPServer
import sys
from urllib.parse import parse_qsl, urlsplit

if __package__:
    from .demo_flow import APIError, Demo, require
else:
    if __name__ == "__main__":
        sys.dont_write_bytecode = True
        sys.path.insert(0, str(Path(__file__).resolve().parent))
    from demo_flow import APIError, Demo, require


DIST = Path(__file__).resolve().parents[1] / "dist"
PREFIX = "/api/v1"
UUID = r"([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})"
ROUTES = (
    (r"/agent/sessions", {"POST": "create"}),
    (r"/agent/sessions/" + UUID, {"GET": "session"}),
    (r"/agent/sessions/" + UUID + "/messages", {"POST": "message"}),
    (r"/stations", {"GET": "stations"}),
    (r"/bookings", {"POST": "reserve"}),
    (r"/bookings/" + UUID, {"PATCH": "move"}),
    (r"/bookings/" + UUID + "/cancel", {"POST": "cancel"}),
    (r"/me", {"GET": "profile", "PATCH": "correct", "DELETE": "delete"}),
    (r"/me/export", {"GET": "export"}),
    (r"/handoff", {"POST": "handoff"}),
)
TYPES = {
    "/assets/app.js": "text/javascript; charset=utf-8",
    "/assets/app.css": "text/css; charset=utf-8",
}


def route(path, method):
    for expression, methods in ROUTES:
        match = re.fullmatch(expression, path)
        if match:
            require(method in methods, "method_not_allowed")
            return methods[method], match[1] if match.groups() else None
    raise APIError("not_found")


def static_path(path, query):
    if path in ("/", "/index.html"):
        args = parse_qsl(query, keep_blank_values=True)
        require(all(k in ("source_channel", "scenario") and re.fullmatch(r"[A-Za-z0-9_-]{0,32}", v)
                    for k, v in args))
        file = DIST / "index.html"
        content_type = "text/html; charset=utf-8"
    else:
        require(not query and path in TYPES, "not_found")
        file = DIST / path[1:]
        content_type = TYPES[path]
    require(not DIST.is_symlink() and file.resolve().is_relative_to(DIST) and file.is_file(), "not_found")
    return file, content_type


def unique_fields(pairs):
    data = dict(pairs)
    require(len(data) == len(pairs))
    return data


def invalid_constant(_):
    raise APIError("invalid_request")


class Handler(BaseHTTPRequestHandler):
    server_version = "LocalDemo"
    sys_version = ""
    timeout = 8

    def log_message(self, *_):
        # No request line, query strings, headers, body or session data in logs.
        pass

    def send_error(self, code, message=None, explain=None):
        self.failure(APIError("method_not_allowed" if code == 501 else "invalid_request"))

    def reply(self, status, raw, content_type, download=False):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                         "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        if download:
            self.send_header("Content-Disposition", 'attachment; filename="rider-demo.json"')
        self.end_headers()
        if getattr(self, "command", "") != "HEAD":
            self.wfile.write(raw)

    def json_reply(self, status, data, download=False):
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
        self.reply(status, raw, "application/json; charset=utf-8", download)

    def failure(self, error):
        self.json_reply(error.status, error.payload())

    def local_origin(self):
        hosts = self.headers.get_all("Host", [])
        require(len(hosts) == 1, "local_only")
        host = hosts[0].lower()
        require(re.fullmatch(r"(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9][0-9]{0,4})?", host),
                "local_only")
        origins = self.headers.get_all("Origin", [])
        require(not origins or (len(origins) == 1 and origins[0].lower() == "http://" + host), "local_only")
        require(self.headers.get("Sec-Fetch-Site", "none") in ("same-origin", "none"), "local_only")

    def body(self):
        require("Transfer-Encoding" not in self.headers)
        lengths = self.headers.get_all("Content-Length", [])
        require(len(lengths) < 2 and (not lengths or re.fullmatch(r"[0-9]{1,10}", lengths[0])))
        length = int(lengths[0]) if lengths else 0
        require(length <= 4096, "body_too_large")
        if self.command not in ("PATCH", "POST"):
            require(length == 0)
            return {}
        require(self.headers.get_content_type() == "application/json" and
                self.headers.get_content_charset("utf-8") == "utf-8", "json_required")
        require(length > 0)
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"), object_pairs_hook=unique_fields,
                              parse_constant=invalid_constant)
        except (ValueError, RecursionError, TimeoutError):
            raise APIError("invalid_request") from None
        require(type(data) is dict)
        return data

    def handle_request(self):
        try:
            self.local_origin()
            require(self.path.startswith("/") and not self.path.startswith("//") and "#" not in self.path)
            url = urlsplit(self.path)
            if url.path.startswith(PREFIX + "/"):
                require(not url.query)
                action, ref = route(url.path[len(PREFIX):], self.command)
                tokens = self.headers.get_all("X-Session-Token", [])
                require(len(tokens) <= 1, "session_expired")
                data = self.server.demo.execute(action, ref, tokens[0] if tokens else None, self.body())
                self.json_reply(200, data, download=action == "export")
            else:
                require(self.command in ("GET", "HEAD"), "method_not_allowed")
                file, mime = static_path(url.path, url.query)
                self.reply(200, file.read_bytes(), mime)
        except APIError as exc:
            self.failure(exc)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            pass
        except Exception:
            self.failure(APIError("internal_error"))

    do_GET = do_HEAD = do_POST = do_PATCH = do_DELETE = do_OPTIONS = do_PUT = handle_request


class DemoServer(ThreadingHTTPServer):
    def __init__(self, host="127.0.0.1", port=8080, demo=None):
        if host not in ("127.0.0.1", "0.0.0.0"):
            raise ValueError("Only loopback or container binding is supported")
        if host == "0.0.0.0" and not (Path("/.dockerenv").is_file() or Path("/run/.containerenv").is_file()):
            raise ValueError("Wildcard binding is limited to the demo container")
        self.demo = demo or Demo()
        super().__init__((host, port), Handler)

    def server_bind(self):
        # A local fixture never needs reverse hostname lookup.
        TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]

    def service_actions(self):
        self.demo.purge()

    def handle_error(self, request, client_address):
        # Socket failures must not produce tracebacks containing request values.
        pass

    def server_close(self):
        super().server_close()
        with self.demo.lock:
            self.demo.sessions.clear()


def main():
    parser = argparse.ArgumentParser(description="同路小站 · 仅限本机合成数据演示")
    parser.add_argument("--host", choices=("127.0.0.1", "0.0.0.0"), default="127.0.0.1",
                        help="0.0.0.0 仅限容器内使用，宿主机映射至回环地址")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("端口应在 0 到 65535 之间")
    try:
        with DemoServer(args.host, args.port) as server:
            server.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        return
    except ValueError as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
