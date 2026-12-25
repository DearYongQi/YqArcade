#!/usr/bin/env python3
"""带 COOP/COEP 的静态服务，供 mGBA 等需要 SharedArrayBuffer 的 wasm 核心使用。

用法: python3 serve_preview.py [port]
根目录固定为 ~/Desktop/YqArcade/WebPreview
"""
import functools
import http.server
import os
import socketserver
import sys

ROOT = os.path.expanduser("~/Desktop/YqArcade/WebPreview")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 9005


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "cross-origin")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    handler = functools.partial(Handler, directory=ROOT)
    with Server(("0.0.0.0", PORT), handler) as httpd:
        print("serving %s on 0.0.0.0:%d (COOP/COEP on)" % (ROOT, PORT), flush=True)
        httpd.serve_forever()
