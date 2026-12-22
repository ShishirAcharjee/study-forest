import { TREE_MINUTES, initialState, pendingMs, goalMs, stats, fmt } from './core.js';
import { Scene, phaseNow } from './scene.js';

const $ = (id) => document.getElementById(id);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const send = (type, extra) => chrome.runtime.sendMessage({ type, ...extra });

let state = (await chrome.storage.local.get('state')).state;
if (!state) { await send('tick'); state = (await chrome.storage.local.get('state')).state || initialState(); }

let scene;
const setPhase = () => { const p = phaseNow(state.sky); document.documentElement.dataset.phase = p; scene?.setPhase(p); };
setPhase();
scene = new Scene($('canvas'));
setPhase();

for (const m of TREE_MINUTES) $('minutes').add(new Option(`${m} min`, m));

let note = '', noteUntil = 0;
const say = (text) => { note = text; noteUntil = Date.now() + 6000; };

chrome.storage.onChanged.addListener((changes) => {
  if (!changes.state) return;
  const before = state;
  state = changes.state.newValue || initialState();
  if (state.trees.length === before.trees.length) state.trees = before.trees; // same forest, skip re-planting
  else if (state.trees.length > before.trees.length) {
    const t = state.trees.at(-1);
    scene.celebrate(t.species);
    say(`${cap(t.species)} fully grown. That makes ${state.trees.length}.`);
  }
  setPhase();
  renderTasks();
  tick();
});

let asked = 0;
function tick() {
  const now = Date.now(), t = state.timer, extra = pendingMs(state, now);
  const total = Math.floor((t.sessionMs + extra) / 1000);
  const parts = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, '0'));
  const text = (total >= 3600 ? parts : parts.slice(1)).join(':');
  if ($('clock').dataset.t !== text) {
    $('clock').dataset.t = text;
    $('clock').replaceChildren(...[...text].map((c) => Object.assign(document.createElement('span'), { textContent: c, className: c === ':' ? 'sep' : '' })));
  }

  const grown = state.sapling.ms + extra;
  const left = Math.max(1, Math.ceil((goalMs(state) - grown) / 60_000));
  const task = state.tasks.find((x) => x.id === t.taskId);
  const kind = state.sapling.species;
  let status;
  if (now < noteUntil) status = note;
  else if (t.away) status = 'Paused, because your computer was asleep or Chrome was closed';
  else if (t.running) status = `${left} min until this ${kind} is grown`;
  else if (t.sessionMs) status = 'Paused. Your tree will wait for you.';
  else if (grown > 1000) status = `Your ${kind} needs ${left} more min`;
  else status = `Study for ${state.treeMinutes} min to grow this ${kind}`;
  $('status').textContent = status;

  $('toggle').textContent = t.running ? 'Pause' : t.sessionMs ? 'Resume' : 'Start studying';
  $('end').hidden = !t.sessionMs && !t.running;

  const s = stats(state, now);
  $('s-today').textContent = fmt(s.today);
  $('s-week').textContent = fmt(s.week);
  $('s-streak').textContent = `${s.streak} ${s.streak === 1 ? 'day' : 'days'}`;
  $('s-trees').textContent = s.trees;
  $('minutes').value = state.treeMinutes;
  $('sky').value = state.sky;
  if (task) { const el = document.querySelector('li.active .time'); if (el) el.textContent = fmt(task.ms + extra); }

  scene.set({ trees: state.trees, sapling: state.sapling, growth: Math.min(1, grown / goalMs(state)), running: t.running });

  // The background worker owns the state. Nudge it when a tree is due or time jumped.
  const due = t.running && (grown >= goalMs(state) || (extra === 0 && now - t.lastTick > 5000));
  if (due && now - asked > 1500) { asked = now; send('tick'); }
}

function renderTasks() {
  const order = [...state.tasks.filter((t) => !t.done), ...state.tasks.filter((t) => t.done)];
  const focus = document.activeElement?.dataset?.key;
  $('tasks').replaceChildren(...order.map((task) => {
    const active = task.id === state.timer.taskId;
    const li = document.createElement('li');
    li.className = `${active ? 'active' : ''} ${task.done ? 'done' : ''}`;
    const make = (tag, props) => Object.assign(document.createElement(tag), props);
    const label = make('label', {});
    const box = make('input', { type: 'checkbox', checked: task.done, onchange: () => send('toggleTask', { id: task.id }) });
    box.dataset.key = 'c' + task.id;
    label.append(box, make('span', { className: 'title', textContent: task.title }));
    li.append(label);
    if (task.ms >= 60_000 || active) li.append(make('span', { className: 'time', textContent: fmt(task.ms) }));
    if (!task.done) {
      const on = active && state.timer.running;
      const b = make('button', { type: 'button', textContent: on ? 'Pause' : 'Study', onclick: () => (on ? send('pause') : send('start', { taskId: task.id })) });
      b.setAttribute('aria-label', `${b.textContent}: ${task.title}`);
      b.dataset.key = 's' + task.id;
      li.append(b);
    }
    const del = make('button', { type: 'button', className: 'del', textContent: '×', title: 'Delete task', onclick: () => send('deleteTask', { id: task.id }) });
    del.setAttribute('aria-label', `Delete task: ${task.title}`);
    li.append(del);
    return li;
  }));
  if (focus) document.querySelector(`[data-key="${focus}"]`)?.focus();
  $('empty').hidden = order.length > 0;
}

$('toggle').onclick = () => send(state.timer.running ? 'pause' : 'start');
$('end').onclick = () => {
  say(`Session saved: ${fmt(state.timer.sessionMs + pendingMs(state, Date.now()))} of study`);
  send('end');
};
$('add').onsubmit = (e) => {
  e.preventDefault();
  const title = $('new-task').value.trim();
  if (title) send('addTask', { title });
  $('new-task').value = '';
};
$('minutes').onchange = (e) => send('setTreeMinutes', { value: Number(e.target.value) });
$('sky').onchange = (e) => send('setSky', { value: e.target.value });

// Point at a tree to see when it was grown and what for
$('canvas').onmousemove = (e) => {
  const p = scene.treeAt(e.offsetX, e.offsetY);
  $('tip').hidden = !p;
  if (!p) return;
  const date = new Date(p.tree.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  $('tip').textContent = `${cap(p.tree.species)}, ${p.tree.minutes} min, ${date}${p.tree.task ? `. ${p.tree.task}` : ''}`;
  $('tip').style.left = `${Math.max(120, Math.min(scene.W - 120, p.x))}px`;
  $('tip').style.top = `${Math.max(60, p.y - p.h - 4)}px`;
};
$('canvas').onmouseleave = () => { $('tip').hidden = true; };

renderTasks();
tick();
setInterval(tick, 250);
setInterval(setPhase, 60_000);
