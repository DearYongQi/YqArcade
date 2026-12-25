#!/usr/bin/env python3
"""YqArcade 本地预览服务：带 COOP/COEP 头，让 SharedArrayBuffer 可用（EmulatorJS 线程核心需要）。"""
import http.server
import socketserver
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "cross-origin")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 9000
    root = sys.argv[2] if len(sys.argv) > 2 else "."
    Handler.directory = root
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("0.0.0.0", port), Handler) as httpd:
        print(f"serving {root} on 0.0.0.0:{port} (COOP/COEP enabled)")
        httpd.serve_forever()
