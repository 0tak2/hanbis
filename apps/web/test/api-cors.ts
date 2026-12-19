import type { IncomingMessage, ServerResponse } from 'node:http';

export const testApiOrigin = 'http://127.0.0.1:4411';
export const testWebOrigin = 'http://127.0.0.1:3301';

export function handleTestCors(request: IncomingMessage, response: ServerResponse) {
  if (request.headers.origin === testWebOrigin) {
    response.setHeader('Access-Control-Allow-Origin', testWebOrigin);
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE');
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  }
  if (request.method !== 'OPTIONS') return false;
  response.writeHead(204).end();
  return true;
}
