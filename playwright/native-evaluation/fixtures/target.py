#!/usr/bin/env python3
"""Synthetic OpenAI and MCP endpoints for the isolated one-example proof."""

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = '127.0.0.1'
PORT = 18675
SOURCE_ID = '7f8f2d21-5b7e-4d6b-9c42-1c0e6e4d7a03'
SOURCE_HASH = '1' * 64
ACTUAL = 'ACTUAL6765: Timing never matters when comparing investments. [1]'
lock = threading.Lock()
stats = {
    'model_requests': 0,
    'model_initial_requests': 0,
    'model_tool_result_requests': 0,
    'reference_seen_by_model': False,
    'question_seen_by_model': False,
    'mcp_initialize': 0,
    'mcp_tool_list': 0,
    'mcp_tool_calls': 0,
    'mcp_scope_header_seen': False,
}


def count(**values):
    with lock:
        for name, value in values.items():
            if isinstance(value, bool):
                stats[name] = stats[name] or value
            else:
                stats[name] += value


def source_payload():
    return {
        'answer': 'Synthetic source: compare investments on the same time basis.',
        'mode': 'documents',
        'sources_used': 1,
        'sources': [{
            'reference': 'https://example.invalid/time-value-of-money',
            'reference_type': 'html',
            'source_type': 'document',
            'title': 'Synthetic time-value source',
            'source_id': SOURCE_ID,
            'chunk_id': 'seed-chunk-time-value-01',
            'content_hash': SOURCE_HASH,
            'citation_anchor': 'page 1',
            'chunks': [{
                'content': 'Compare investments using values at a common time.',
                'page_number': 1,
                'source_id': SOURCE_ID,
                'chunk_id': 'seed-chunk-time-value-01',
                'content_hash': SOURCE_HASH,
                'citation_anchor': 'page 1',
            }],
        }],
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, _format, *_args):
        pass

    def reply(self, status, body, content_type='application/json'):
        payload = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == '/health':
            self.reply(200, {'ok': True})
        elif self.path == '/stats':
            with lock:
                result = dict(stats)
            self.reply(200, result)
        else:
            self.reply(404, {'error': 'not found'})

    def do_POST(self):
        length = int(self.headers.get('Content-Length', '0'))
        if length <= 0 or length > 1048576:
            self.reply(400, {'error': 'invalid length'})
            return
        try:
            body = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            self.reply(400, {'error': 'invalid JSON'})
            return
        if self.path in ('/mcp', '/mcp/klicker/kb'):
            self.mcp(body)
        elif self.path == '/v1/chat/completions':
            self.completion(body)
        else:
            self.reply(404, {'error': 'not found'})

    def mcp(self, body):
        method = body.get('method')
        request_id = body.get('id')
        if method == 'initialize':
            count(mcp_initialize=1,
                  mcp_scope_header_seen=bool(self.headers.get('X-Doc-Query-Scope-Token')))
            result = {
                'protocolVersion': body.get('params', {}).get('protocolVersion', '2025-03-26'),
                'capabilities': {'tools': {}},
                'serverInfo': {'name': 'synthetic-kb', 'version': '1'},
            }
        elif method == 'notifications/initialized':
            self.reply(202, b'')
            return
        elif method == 'tools/list':
            count(mcp_tool_list=1)
            result = {'tools': [{
                'name': 'doc_query',
                'description': 'Search the synthetic source.',
                'inputSchema': {
                    'type': 'object',
                    'properties': {'query': {'type': 'string'}},
                    'required': ['query'],
                },
            }]}
        elif method == 'tools/call':
            count(mcp_tool_calls=1)
            payload = source_payload()
            result = {
                'content': [{'type': 'text', 'text': json.dumps(payload)}],
                'structuredContent': payload,
                'isError': False,
            }
        else:
            self.reply(200, {'jsonrpc': '2.0', 'id': request_id,
                             'error': {'code': -32601, 'message': 'Method not found'}})
            return
        self.reply(200, {'jsonrpc': '2.0', 'id': request_id, 'result': result})

    def completion(self, body):
        messages = body.get('messages', [])
        saw_tool = any(message.get('role') == 'tool' for message in messages)
        encoded = json.dumps(messages)
        count(model_requests=1, model_initial_requests=int(not saw_tool),
              model_tool_result_requests=int(saw_tool),
              question_seen_by_model='QUESTION6765' in encoded,
              reference_seen_by_model='REFERENCE6765' in encoded)
        tool_name = next((item.get('function', {}).get('name')
                          for item in body.get('tools', [])
                          if item.get('function', {}).get('name', '').endswith('doc_query')),
                         None)
        if tool_name and not saw_tool:
            delta = {'role': 'assistant', 'tool_calls': [{
                'index': 0,
                'id': 'synthetic-search',
                'type': 'function',
                'function': {'name': tool_name, 'arguments': '{"query":"time value"}'},
            }]}
            finish = 'tool_calls'
        else:
            delta = {'role': 'assistant', 'content': ACTUAL}
            finish = 'stop'
        event = {'id': 'synthetic-completion', 'object': 'chat.completion.chunk',
                 'created': int(time.time()), 'model': body.get('model', 'synthetic'),
                 'choices': [{'index': 0, 'delta': delta, 'finish_reason': finish}]}
        usage = {'id': 'synthetic-completion', 'object': 'chat.completion.chunk',
                 'choices': [], 'usage': {'prompt_tokens': 10, 'completion_tokens': 5,
                                          'total_tokens': 15}}
        payload = ''.join('data: ' + json.dumps(event) + '\n\n' for event in [event, usage])
        self.reply(200, (payload + 'data: [DONE]\n\n').encode(), 'text/event-stream')


if __name__ == '__main__':
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
