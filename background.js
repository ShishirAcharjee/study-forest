// The only place that writes state. Pages send actions here and read storage.
import { apply, initialState, goalMs } from './core.js';

const NAMES = { oak: 'An oak', birch: 'A birch', cherry: 'A cherry', maple: 'A maple', pine: 'A pine', willow: 'A willow' };
let queue = Promise.resolve();

function dispatch(action) {
  const job = queue.then(async () => {
    const saved = (await chrome.storage.local.get('state')).state;
    const state = saved || initialState();
    const grown = apply(state, action, Date.now());
    await chrome.storage.local.set({ state });
    await sync(state);
    if (grown.length) announce(grown, state);
  });
  queue = job.catch((e) => console.error(e));
  return job;
}

async function sync(state) {
  const { timer, sapling } = state;
  if (timer.running) {
    // Keep an existing minute alarm: recreating it on every action would delay it.
    if (!(await chrome.alarms.get('tick'))) chrome.alarms.create('tick', { periodInMinutes: 1 });
    chrome.alarms.create('grown', { when: Date.now() + goalMs(state) - sapling.ms + 200 });
  } else {
    await chrome.alarms.clearAll();
  }
  chrome.action.setBadgeBackgroundColor({ color: '#2f6b4a' });
  chrome.action.setBadgeTextColor({ color: '#ffffff' });
  chrome.action.setBadgeText({ text: timer.running ? `${Math.floor(timer.sessionMs / 60_000)}m` : '' });
}

function announce(grown, state) {
  const tree = grown[grown.length - 1];
  const n = state.trees.length;
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/128.png',
    title: `${NAMES[tree.species]} is fully grown`,
    message: `Your forest has ${n} ${n === 1 ? 'tree' : 'trees'}. The next one has started growing.`,
  });
}

chrome.runtime.onMessage.addListener((action, _sender, reply) => {
  dispatch(action).then(() => reply({ ok: true }), (e) => reply({ ok: false, error: String(e) }));
  return true;
});
chrome.alarms.onAlarm.addListener(() => dispatch({ type: 'tick' }));
chrome.runtime.onStartup.addListener(() => dispatch({ type: 'tick' }));
chrome.runtime.onInstalled.addListener(() => dispatch({ type: 'tick' }));
