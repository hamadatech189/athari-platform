import {createServer} from 'node:http';

// Local empty fixture for smoke checks only. It does not model authentication or RLS.
const server = createServer((request, response) => {
  if (request.url === '/health' && request.method === 'GET') {
    response.writeHead(200, {'content-type': 'application/json'}).end('{"ok":true}');
    return;
  }
  if (request.url?.startsWith('/rest/v1/') && ['GET', 'POST'].includes(request.method)) {
    request.resume();
    response.writeHead(200, {'content-type': 'application/json'}).end('[]');
    return;
  }
  response.writeHead(404, {'content-type': 'application/json'}).end('{"error":"fixture route not implemented"}');
});
server.listen(54329, '127.0.0.1');
