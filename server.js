'use strict';
// A Torre dos Mil Andares — site temporariamente FORA DO AR.
// Servidor mínimo: só serve a página de "fora do ar". O jogo, o login e a
// API do jogo estão desligados. O código do jogo continua no histórico git.
// (Node puro, sem dependências, para o deploy não quebrar.)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PAGE = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
const SW_UNREGISTER = "self.addEventListener('install',()=>{self.registration.unregister();});\nself.addEventListener('activate',()=>{self.clients.claim();});\n";
const PORT = process.env.PORT || 3000;

http.createServer((req, res) => {
  const url = String(req.url || '/').split('?')[0];
  if (url === '/api/version') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ off: true, version: 'offline' }));
    return;
  }
  if (url === '/sw.js') {
    // Desliga o service worker antigo, que poderia continuar servindo
    // o jogo a partir do cache do navegador.
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(SW_UNREGISTER);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(PAGE);
}).listen(PORT, () => console.log('[offline] ouvindo na porta ' + PORT));
