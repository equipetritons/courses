'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'lists.json');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY = 64 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
let lists = [];
let saveQueue = Promise.resolve();

function cleanText(value, label, maxLength) {
  if (typeof value !== 'string') throw new HttpError(400, `${label} doit être du texte.`);
  const text = value.trim();
  if (!text || text.length > maxLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) {
    throw new HttpError(400, `${label} est obligatoire et doit contenir au plus ${maxLength} caractères.`);
  }
  return text;
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    req.setEncoding('utf8');
    req.on('data', chunk => {
      if (tooLarge) return;
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY) {
        tooLarge = true;
        reject(new HttpError(413, 'La requête est trop volumineuse.'));
      }
    });
    req.on('end', () => {
      if (tooLarge) return;
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { reject(new HttpError(400, 'Le corps de la requête doit être un JSON valide.')); }
    });
    req.on('error', error => { if (!tooLarge) reject(error); });
  });
}

function persist() {
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    const tempFile = path.join(DATA_DIR, `.lists-${process.pid}-${randomUUID()}.tmp`);
    try {
      await fs.promises.writeFile(tempFile, `${JSON.stringify(lists, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
      await fs.promises.rename(tempFile, DATA_FILE);
    } catch (error) {
      await fs.promises.rm(tempFile, { force: true }).catch(() => {});
      throw error;
    }
  });
  return saveQueue;
}

function findList(id) {
  const list = lists.find(entry => entry.id === id);
  if (!list) throw new HttpError(404, 'Cette liste est introuvable.');
  return list;
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'api' || parts[1] !== 'lists') throw new HttpError(404, 'Route introuvable.');
  const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};

  if (parts.length === 2 && req.method === 'GET') return sendJson(res, 200, { lists });
  if (parts.length === 2 && req.method === 'POST') {
    const name = cleanText(body.name, 'Le nom de la liste', 60);
    const list = { id: randomUUID(), name, createdAt: new Date().toISOString(), items: [] };
    lists.push(list);
    await persist();
    return sendJson(res, 201, { list });
  }
  if (parts.length === 3 && req.method === 'PATCH') {
    const list = findList(parts[2]);
    list.name = cleanText(body.name, 'Le nom de la liste', 60);
    await persist();
    return sendJson(res, 200, { list });
  }
  if (parts.length === 3 && req.method === 'DELETE') {
    const index = lists.findIndex(entry => entry.id === parts[2]);
    if (index < 0) throw new HttpError(404, 'Cette liste est introuvable.');
    lists.splice(index, 1);
    await persist();
    return sendJson(res, 200, { ok: true });
  }
  if (parts.length === 4 && parts[3] === 'items' && req.method === 'POST') {
    const list = findList(parts[2]);
    const name = cleanText(body.name, 'Le nom de l’article', 100);
    const quantity = body.quantity === undefined ? '1' : cleanText(String(body.quantity), 'La quantité', 24);
    if (!/^\d+(?:[.,]\d+)?(?:\s*[\p{L}]+)?$/u.test(quantity)) throw new HttpError(400, 'Indiquez une quantité simple, par exemple « 2 » ou « 500 g ».');
    const item = { id: randomUUID(), name, quantity, bought: false };
    list.items.push(item);
    await persist();
    return sendJson(res, 201, { item });
  }
  if (parts.length === 5 && parts[3] === 'items') {
    const list = findList(parts[2]);
    const index = list.items.findIndex(entry => entry.id === parts[4]);
    if (index < 0) throw new HttpError(404, 'Cet article est introuvable.');
    if (req.method === 'PATCH') {
      const item = list.items[index];
      if (Object.hasOwn(body, 'name')) item.name = cleanText(body.name, 'Le nom de l’article', 100);
      if (Object.hasOwn(body, 'quantity')) {
        item.quantity = cleanText(String(body.quantity), 'La quantité', 24);
        if (!/^\d+(?:[.,]\d+)?(?:\s*[\p{L}]+)?$/u.test(item.quantity)) throw new HttpError(400, 'Indiquez une quantité simple, par exemple « 2 » ou « 500 g ».');
      }
      if (Object.hasOwn(body, 'bought')) {
        if (typeof body.bought !== 'boolean') throw new HttpError(400, 'Le statut acheté doit être vrai ou faux.');
        item.bought = body.bought;
      }
      if (!['name', 'quantity', 'bought'].some(key => Object.hasOwn(body, key))) throw new HttpError(400, 'Aucune modification à enregistrer.');
      await persist();
      return sendJson(res, 200, { item });
    }
    if (req.method === 'DELETE') {
      list.items.splice(index, 1);
      await persist();
      return sendJson(res, 200, { ok: true });
    }
  }
  throw new HttpError(405, 'Méthode non autorisée.');
}

function serveStatic(req, res, url) {
  if (!['GET', 'HEAD'].includes(req.method)) throw new HttpError(405, 'Méthode non autorisée.');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { throw new HttpError(400, 'Adresse invalide.'); }
  if (pathname.includes('\\') || pathname.split('/').includes('..')) throw new HttpError(403, 'Accès refusé.');
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (!file.startsWith(`${PUBLIC_DIR}${path.sep}`)) throw new HttpError(403, 'Accès refusé.');
  let stat;
  try { stat = fs.statSync(file); }
  catch { throw new HttpError(404, 'Fichier introuvable.'); }
  if (!stat.isFile()) throw new HttpError(404, 'Fichier introuvable.');
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Content-Length': stat.size, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

async function start() {
  await fs.promises.mkdir(DATA_DIR, { recursive: true });
  try {
    const parsed = JSON.parse(await fs.promises.readFile(DATA_FILE, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('Le fichier de données doit contenir une liste JSON.');
    lists = parsed;
  } catch (error) {
    if (error.code === 'ENOENT') await fs.promises.writeFile(DATA_FILE, '[]\n', { encoding: 'utf8', mode: 0o600 });
    else throw new Error(`Impossible de lire ${DATA_FILE}: ${error.message}`);
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else serveStatic(req, res, url);
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) console.error(error);
      sendJson(res, status, { error: status === 500 ? 'Une erreur interne est survenue.' : error.message });
    }
  });
  server.listen(PORT, HOST, () => console.log(`Panier local disponible : http://${HOST}:${PORT}`));
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch(error => { console.error(error.message); process.exit(1); });
