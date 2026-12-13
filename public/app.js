'use strict';

const state = { lists: [], activeId: null };
const $ = selector => document.querySelector(selector);
const listNav = $('#list-nav');
const itemList = $('#item-list');
const notice = $('#notice');
let noticeTimer;

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Une erreur est survenue.');
  return data;
}

function tell(message) {
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3500);
}

function currentList() { return state.lists.find(list => list.id === state.activeId) || null; }

async function refresh(preferredId = state.activeId) {
  const data = await request('/api/lists');
  state.lists = data.lists;
  state.activeId = state.lists.some(list => list.id === preferredId) ? preferredId : (state.lists[0]?.id || null);
  render();
}

function render() {
  const active = currentList();
  $('#list-count').textContent = String(state.lists.length).padStart(2, '0');
  listNav.replaceChildren();
  for (const list of state.lists) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `nav-list${list.id === state.activeId ? ' active' : ''}`;
    button.setAttribute('aria-current', list.id === state.activeId ? 'page' : 'false');
    const icon = document.createElement('span'); icon.className = 'nav-icon'; icon.textContent = list.id === state.activeId ? '✳' : '○';
    const name = document.createElement('span'); name.textContent = list.name;
    button.append(icon, name);
    button.addEventListener('click', () => { state.activeId = list.id; render(); });
    listNav.append(button);
  }
  $('#empty-state').hidden = Boolean(active);
  $('#list-view').hidden = !active;
  if (!active) return;
  $('#active-list-title').textContent = active.name;
  $('#list-date').textContent = `LISTE · ${new Date(active.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase()}`;
  const bought = active.items.filter(item => item.bought).length;
  const pending = active.items.length - bought;
  $('#list-summary').textContent = active.items.length ? `${pending ? `${pending} chose${pending > 1 ? 's' : ''} à trouver` : 'Tout est coché'} · ${active.items.length} article${active.items.length > 1 ? 's' : ''} au total` : 'Le marché attend.';
  $('#item-count').textContent = `${pending} à prendre`;
  $('#progress-label').textContent = `${bought} / ${active.items.length} achetés`;
  $('#all-done').hidden = !active.items.length || pending !== 0;
  itemList.replaceChildren();
  active.items.forEach((item, index) => itemList.append(buildItem(item, index)));
}

function buildItem(item, index) {
  const row = document.createElement('li');
  row.className = `item-row${item.bought ? ' bought' : ''}`;
  row.style.animationDelay = `${Math.min(index * 35, 245)}ms`;
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox'; checkbox.className = 'item-check'; checkbox.checked = item.bought;
  checkbox.setAttribute('aria-label', `${item.bought ? 'Marquer comme à acheter' : 'Marquer comme acheté'} : ${item.name}`);
  checkbox.addEventListener('change', async () => {
    try { await request(`/api/lists/${state.activeId}/items/${item.id}`, { method: 'PATCH', body: JSON.stringify({ bought: checkbox.checked }) }); await refresh(); }
    catch (error) { tell(error.message); }
  });
  const name = document.createElement('span'); name.className = 'item-name'; name.textContent = item.name;
  const quantity = document.createElement('span'); quantity.className = 'item-quantity'; quantity.textContent = item.quantity;
  const actions = document.createElement('div'); actions.className = 'row-actions';
  const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'icon-button'; edit.textContent = '✎'; edit.setAttribute('aria-label', `Modifier ${item.name}`);
  edit.addEventListener('click', () => editItem(row, item));
  const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'icon-button remove'; remove.textContent = '×'; remove.setAttribute('aria-label', `Supprimer ${item.name}`);
  remove.addEventListener('click', async () => {
    try { await request(`/api/lists/${state.activeId}/items/${item.id}`, { method: 'DELETE' }); await refresh(); }
    catch (error) { tell(error.message); }
  });
  actions.append(edit, remove); row.append(checkbox, name, quantity, actions);
  return row;
}

function editItem(row, item) {
  const fields = document.createElement('div'); fields.className = 'edit-fields';
  const name = document.createElement('input'); name.value = item.name; name.maxLength = 100; name.setAttribute('aria-label', 'Nom de l’article');
  const quantity = document.createElement('input'); quantity.value = item.quantity; quantity.maxLength = 24; quantity.className = 'qty-edit'; quantity.setAttribute('aria-label', 'Quantité');
  const actions = document.createElement('div'); actions.className = 'row-actions';
  const save = document.createElement('button'); save.type = 'button'; save.className = 'icon-button'; save.textContent = '✓'; save.setAttribute('aria-label', 'Enregistrer');
  const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'icon-button'; cancel.textContent = '↶'; cancel.setAttribute('aria-label', 'Annuler');
  save.addEventListener('click', async () => {
    try { await request(`/api/lists/${state.activeId}/items/${item.id}`, { method: 'PATCH', body: JSON.stringify({ name: name.value, quantity: quantity.value }) }); await refresh(); }
    catch (error) { tell(error.message); }
  });
  cancel.addEventListener('click', render);
  actions.append(save, cancel); fields.append(name, quantity);
  row.replaceChildren(fields, actions);
  name.focus(); name.select();
  fields.addEventListener('keydown', event => { if (event.key === 'Enter') save.click(); if (event.key === 'Escape') render(); });
}

$('#new-list-form').addEventListener('submit', async event => {
  event.preventDefault(); const input = $('#new-list-name');
  try { const data = await request('/api/lists', { method: 'POST', body: JSON.stringify({ name: input.value }) }); input.value = ''; await refresh(data.list.id); }
  catch (error) { tell(error.message); }
});
$('#new-item-form').addEventListener('submit', async event => {
  event.preventDefault(); const name = $('#new-item-name'); const quantity = $('#new-item-quantity');
  try { await request(`/api/lists/${state.activeId}/items`, { method: 'POST', body: JSON.stringify({ name: name.value, quantity: quantity.value || '1' }) }); name.value = ''; quantity.value = '1'; await refresh(); name.focus(); }
  catch (error) { tell(error.message); }
});
$('#rename-list').addEventListener('click', async () => {
  const active = currentList(); if (!active) return;
  const name = window.prompt('Nouveau nom pour cette liste :', active.name);
  if (name === null) return;
  try { await request(`/api/lists/${active.id}`, { method: 'PATCH', body: JSON.stringify({ name }) }); await refresh(active.id); }
  catch (error) { tell(error.message); }
});
$('#delete-list').addEventListener('click', async () => {
  const active = currentList(); if (!active) return;
  if (!window.confirm(`Supprimer « ${active.name} » et tous ses articles ? Cette action est définitive.`)) return;
  try { await request(`/api/lists/${active.id}`, { method: 'DELETE' }); await refresh(); }
  catch (error) { tell(error.message); }
});

refresh().catch(error => tell(`Chargement impossible : ${error.message}`));
