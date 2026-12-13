'use strict';
// All data lives in this browser only (localStorage); nothing is sent anywhere.
const KEY = 'courses.v1';
const $ = (id) => document.getElementById(id);
let db = load();
let current = null; // id of the open list, or null for the home screen

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.lists)) return d;
  } catch (e) { /* corrupted data: start fresh */ }
  return { lists: [] };
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text; // textContent avoids HTML injection
  return e;
};

function render() {
  const view = $('view');
  view.replaceChildren();
  const list = db.lists.find((l) => l.id === current);
  if (current && !list) current = null;
  $('back').hidden = !list;
  $('title').textContent = list ? list.name : 'Mes listes';
  $('addInput').placeholder = list ? 'Ajouter un article…' : 'Nouvelle liste…';

  if (!list) {
    if (!db.lists.length) view.append(el('p', 'empty', 'Aucune liste. Crée-en une ci-dessous.'));
    const ul = el('ul');
    db.lists.forEach((l) => {
      const li = el('li');
      const lbl = el('span', 'lbl', l.name);
      const todo = l.items.filter((i) => !i.done).length;
      const cnt = el('span', 'count', todo + ' à prendre');
      const del = el('button', 'del', '🗑');
      del.setAttribute('aria-label', 'Supprimer la liste');
      lbl.onclick = cnt.onclick = () => { current = l.id; render(); };
      del.onclick = () => {
        if (confirm('Supprimer la liste « ' + l.name + ' » ?')) {
          db.lists = db.lists.filter((x) => x.id !== l.id); save(); render();
        }
      };
      li.append(lbl, cnt, del);
      ul.append(li);
    });
    view.append(ul);
    return;
  }

  if (!list.items.length) view.append(el('p', 'empty', 'Liste vide. Ajoute un article ci-dessous.'));
  const ul = el('ul');
  // Unchecked items first so what is left to buy stays on top.
  [...list.items].sort((a, b) => a.done - b.done).forEach((it) => {
    const li = el('li', it.done ? 'done' : '');
    const chk = el('span', 'chk', it.done ? '✓' : '');
    const lbl = el('span', 'lbl', it.name);
    const del = el('button', 'del', '✕');
    del.setAttribute('aria-label', 'Supprimer');
    const toggle = () => { it.done = !it.done; save(); render(); };
    chk.onclick = lbl.onclick = toggle;
    del.onclick = () => { list.items = list.items.filter((x) => x.id !== it.id); save(); render(); };
    li.append(chk, lbl, del);
    ul.append(li);
  });
  view.append(ul);
  if (list.items.some((i) => i.done)) {
    const b = el('button', 'clear', 'Retirer les articles cochés');
    b.onclick = () => { list.items = list.items.filter((i) => !i.done); save(); render(); };
    view.append(b);
  }
}

$('addForm').onsubmit = (e) => {
  e.preventDefault();
  const name = $('addInput').value.trim();
  if (!name) return;
  const list = db.lists.find((l) => l.id === current);
  if (list) list.items.push({ id: uid(), name, done: false });
  else { const l = { id: uid(), name, items: [] }; db.lists.push(l); current = l.id; }
  $('addInput').value = '';
  save(); render();
  if (list) $('addInput').focus(); // keep keyboard open to add several items quickly
};
$('back').onclick = () => { current = null; render(); };

$('menu').onclick = () => $('dlg').showModal();
$('close').onclick = () => $('dlg').close();
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'courses-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !Array.isArray(d.lists)) throw new Error('format');
    if (!confirm('Remplacer toutes les listes actuelles par ce fichier ?')) return;
    db = d; current = null; save(); render(); $('dlg').close();
  } catch (err) { alert('Fichier invalide.'); }
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
render();
