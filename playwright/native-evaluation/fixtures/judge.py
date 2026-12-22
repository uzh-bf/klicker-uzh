#!/usr/bin/env python3
"""Deterministic judge-model endpoint for an isolated Langfuse test."""

import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        length = int(self.headers.get('Content-Length', '0'))
        if length <= 0 or length > 1048576:
            self.send_error(400)
            return
        try:
            request = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            self.send_error(400)
            return
        messages = json.dumps(request.get('messages', []))
        tools = request.get('tools') or []
        tool = tools[0].get('function', {}) if tools else {}
        print(json.dumps({
            'event': 'judge-request',
            'has_question': 'QUESTION6765' in messages,
            'has_actual': 'ACTUAL6765' in messages,
            'has_reference': 'REFERENCE6765' in messages,
        }), flush=True)
        answer = {
            'score': 'NEEDS_ATTENTION',
            'scoreExplanation': 'Synthetic answer differs from the reference.',
        }
        message = {'role': 'assistant', 'content': json.dumps(answer)}
        if tool:
            message.update(content=None, tool_calls=[{
                'id': 'synthetic-judge-call',
                'type': 'function',
                'function': {
                    'name': tool['name'],
                    'arguments': json.dumps(answer),
                },
            }])
        result = {
            'id': 'synthetic-judge-completion',
            'object': 'chat.completion',
            'created': int(time.time()),
            'model': 'synthetic-base',
            'choices': [{
                'index': 0,
                'message': message,
                'finish_reason': 'tool_calls' if tool else 'stop',
            }],
            'usage': {'prompt_tokens': 12, 'completion_tokens': 8, 'total_tokens': 20},
        }
        payload = json.dumps(result).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, _format, *_args):
        pass


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', 8080), Handler).serve_forever()
