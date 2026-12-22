#!/usr/bin/env python3
"""Allowlisted local proxy whose container can be stopped for an outage test."""

from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Proxy(BaseHTTPRequestHandler):
    def do_GET(self):
        self.forward()

    def do_POST(self):
        self.forward()

    def forward(self):
        accepted = ('/api/public/v2/evaluation-rules/', '/api/public/v3/scores?')
        if not (
            self.path.startswith(accepted)
            or self.path in ('/api/public/otel/v1/traces', '/api/public/health')
        ):
            self.send_error(404)
            return
        body = self.rfile.read(int(self.headers.get('Content-Length', '0')))
        connection = HTTPConnection('langfuse-web', 3000, timeout=5)
        try:
            connection.request(self.command, self.path, body, {
                'Authorization': self.headers.get('Authorization', ''),
                'Content-Type': 'application/json',
            })
            response = connection.getresponse()
            payload = response.read()
            self.send_response(response.status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        finally:
            connection.close()

    def log_message(self, _format, *_args):
        pass


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', 8081), Proxy).serve_forever()
