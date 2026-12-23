import { $, api, hideTip, say } from './ui.js';
import { makeViews } from './views.js';

let me = null;
let turn = 0;

function showLogin() {
  me = null;
  $('main').replaceChildren(); // Nothing stays on the screen after a session ends.
  $('login-box').hidden = false;
  $('nav').hidden = $('me').hidden = true;
}

// Runs one action, and shows a problem in words instead of failing silently.
async function run(action) {
  say();
  try {
    await action();
  } catch (error) {
    if (error.status === 401 && me) {
      showLogin();
      say('Your session ended. Log in again. What you typed is still there.');
    } else {
      // The browser gives this error when the person closes the passkey window.
      say(error.name === 'NotAllowedError' ? 'The passkey window was closed. Nothing was changed.' : error.message);
    }
  }
}

async function load() {
  if (!me) return;
  hideTip();
  const mine = ++turn;
  let name = location.hash.slice(1);
  if (!Object.hasOwn(views, name) || (name === 'people' && me.role !== 'owner')) name = 'overview';
  const nodes = await views[name](me);
  const { total } = await api('items?status=waiting&limit=1');
  if (mine !== turn || !me) return; // A newer page was opened while this one was loading.
  $('main').replaceChildren(...nodes.filter(Boolean));
  $('nav-count').textContent = total;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === `#${name}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
const draw = () => run(load);
const views = makeViews({ draw, run });

async function start() {
  try {
    me = await api('me');
  } catch (error) {
    showLogin();
    if (error.status === 401) return;
    throw error;
  }
  $('login-box').hidden = true;
  $('nav').hidden = $('me').hidden = false;
  $('nav-people').hidden = me.role !== 'owner';
  $('who').textContent = `${me.name} (${me.role})`;
  await load();
}

const on = (id, event, action) => $(id).addEventListener(event, (e) => { e.preventDefault(); run(action); });
on('login', 'click', async () => {
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(await api('login/options', {}));
  const credential = await navigator.credentials.get({ publicKey });
  await api('login', { credential: credential.toJSON() });
  await start();
});
on('setup', 'submit', async () => {
  const code = $('code').value.trim();
  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(await api('passkeys/options', { code }));
  const credential = await navigator.credentials.create({ publicKey });
  await api('passkeys', { code, credential: credential.toJSON() });
  $('code').value = '';
  await start();
});
on('logout', 'click', async () => { await api('logout', {}); location.reload(); });
addEventListener('hashchange', async () => { await draw(); scrollTo(0, 0); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });

if (window.PublicKeyCredential?.parseRequestOptionsFromJSON) run(start);
else say('This browser is too old for passkeys. Update it, or use a newer one.');
