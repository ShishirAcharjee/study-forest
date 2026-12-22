// Pure state logic. No Chrome APIs here, so it can be tested on its own.
export const SPECIES = ['oak', 'birch', 'cherry', 'maple', 'pine', 'willow'];
export const TREE_MINUTES = [5, 15, 25, 45, 60];

// The background worker ticks once a minute. A longer silence than this means
// the computer slept or Chrome was closed, and that time is not study time.
export const AWAY_MS = 3 * 60_000;

export function newSapling(previous) {
  const options = SPECIES.filter((s) => s !== previous);
  return {
    ms: 0,
    seed: Math.floor(Math.random() * 1e9),
    species: options[Math.floor(Math.random() * options.length)],
  };
}

export const initialState = () => ({
  treeMinutes: 25,
  sky: 'auto',
  timer: { running: false, lastTick: 0, sessionMs: 0, taskId: null, away: false },
  sapling: newSapling(),
  trees: [],
  days: {},
  tasks: [],
});

export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const goalMs = (s) => s.treeMinutes * 60_000;

// Time that has passed since the last saved tick (0 if paused or away).
export function pendingMs(s, now) {
  if (!s.timer.running) return 0;
  const dt = now - s.timer.lastTick;
  return dt < 0 || dt > AWAY_MS ? 0 : dt;
}

// Move elapsed time into the saved totals. Returns the trees that finished.
export function settle(s, now) {
  if (!s.timer.running) return [];
  if (now - s.timer.lastTick > AWAY_MS) {
    s.timer.running = false;
    s.timer.away = true;
    return [];
  }
  const dt = pendingMs(s, now);
  s.timer.lastTick = now;
  s.timer.sessionMs += dt;
  s.days[dayKey(now)] = (s.days[dayKey(now)] || 0) + dt;
  const task = s.tasks.find((t) => t.id === s.timer.taskId);
  if (task) task.ms += dt;

  s.sapling.ms += dt;
  const grown = [];
  while (s.sapling.ms >= goalMs(s)) {
    const tree = {
      seed: s.sapling.seed,
      species: s.sapling.species,
      at: now,
      minutes: s.treeMinutes,
      task: task ? task.title : '',
    };
    const left = s.sapling.ms - goalMs(s);
    s.trees.push(tree);
    grown.push(tree);
    s.sapling = newSapling(tree.species);
    s.sapling.ms = left;
  }
  return grown;
}

// Apply one user action. Always settles first so no time goes to the wrong task.
export function apply(s, action, now) {
  const grown = settle(s, now);
  const t = s.timer;
  const find = (id) => s.tasks.find((x) => x.id === id);
  switch (action.type) {
    case 'start':
      if (action.taskId !== undefined) t.taskId = action.taskId;
      if (!t.running) Object.assign(t, { running: true, lastTick: now });
      t.away = false;
      break;
    case 'pause':
      t.running = false;
      break;
    case 'end':
      Object.assign(t, { running: false, sessionMs: 0, away: false });
      break;
    case 'addTask': {
      const title = String(action.title || '').trim().slice(0, 200);
      if (title) s.tasks.push({ id: crypto.randomUUID(), title, done: false, ms: 0 });
      break;
    }
    case 'toggleTask': {
      const task = find(action.id);
      if (task) task.done = !task.done;
      if (task?.done && t.taskId === task.id) t.taskId = null;
      break;
    }
    case 'deleteTask':
      s.tasks = s.tasks.filter((x) => x.id !== action.id);
      if (t.taskId === action.id) t.taskId = null;
      break;
    case 'setTreeMinutes':
      if (TREE_MINUTES.includes(action.value)) s.treeMinutes = action.value;
      break;
    case 'setSky':
      s.sky = action.value;
      break;
  }
  return grown;
}

export function stats(s, now) {
  const extra = pendingMs(s, now);
  const day = (back) => {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - back);
    return (s.days[dayKey(d.getTime())] || 0) + (back === 0 ? extra : 0);
  };
  let week = 0;
  for (let i = 0; i < 7; i++) week += day(i);
  // Today only breaks the streak once it is over.
  let streak = 0;
  for (let i = day(0) >= 60_000 ? 0 : 1; day(i) >= 60_000; i++) streak++;
  return { today: day(0), week, streak, trees: s.trees.length };
}

export function fmt(ms) {
  const m = Math.floor(ms / 60_000);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
