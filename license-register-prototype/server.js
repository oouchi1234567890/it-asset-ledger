const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const port = Number(process.argv[2] ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('ポート番号は1〜65535の整数で指定してください。例　node server.js 4175');
  process.exit(1);
}
const contentTypes = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.md':'text/markdown; charset=utf-8'};

http.createServer((req,res)=>{
  const requested = decodeURIComponent((req.url || '/').split('?')[0]);
  const relative = requested === '/' ? 'index.html' : requested.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(file,(error,data)=>{
    if(error){res.writeHead(error.code==='ENOENT'?404:500);res.end('Not found');return;}
    res.writeHead(200,{'Content-Type':contentTypes[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    res.end(data);
  });
}).on('error', error => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`ポート ${port} は使用中です。起動済みの画面を確認してください。別のポートを指定するとブラウザの保存先が変わります。`);
  if (port === 4173) console.error('別のポートで起動する例　node server.js 4175');
  process.exitCode = 1;
}).listen(port,'127.0.0.1',()=>console.log(`Local prototype: http://127.0.0.1:${port}/`));
