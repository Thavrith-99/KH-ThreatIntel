const $ = (id) => document.getElementById(id);
const say = (text = '') => { $('message').textContent = text; };

async function api(path, body) {
  const response = await fetch(`/v1/${path}`, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;
  const text = typeof data.detail === 'string' ? data.detail : 'Something in the form is not right.';
  throw Object.assign(new Error(text), { status: response.status });
}

// Runs one action, and shows a problem in words instead of failing silently.
async function run(action) {
  say();
  try {
    await action();
  } catch (error) {
    if (error.status === 401 && !$('in').hidden) return show();
    // The browser gives this error when the person closes the passkey window.
    say(error.name === 'NotAllowedError' ? 'The passkey window was closed. Nothing was changed.' : error.message);
  }
}
const on = (id, event, action) => $(id).addEventListener(event, (e) => { e.preventDefault(); run(action); });

const EVENTS = {
  login: 'logged in', logout: 'logged out', passkey_added: 'added a passkey', code_made: 'got a setup code on the server',
  added: 'was added', reset: 'was reset', turned_off: 'was turned off', turned_on: 'was turned on',
};

// Names come from people, so they are only ever added as text, never as HTML.
function row(tag, cells) {
  const line = document.createElement('tr');
  for (const cell of cells) {
    const td = document.createElement(tag);
    td.append(cell);
    line.append(td);
  }
  return line;
}

function button(text, action) {
  const b = document.createElement('button');
  b.textContent = text;
  b.addEventListener('click', () => run(action));
  return b;
}

function showCode(name, code) {
  $('codename').textContent = name;
  $('codevalue').textContent = code;
  $('newcode').hidden = false;
}

async function showOwner(me) {
  const [people, log] = await Promise.all([api('reviewers'), api('account-log')]);
  $('people').replaceChildren(...people.map((p) => {
    const actions = document.createElement('span');
    if (p.id === me.id) actions.textContent = 'This is you';
    else {
      if (p.active) {
        actions.append(button(`Reset ${p.name}`, async () => {
          showCode(p.name, (await api(`reviewers/${p.id}/reset`, {})).setup_code);
          await showOwner(me);
        }));
      }
      actions.append(button(`Turn ${p.active ? 'off' : 'on'} ${p.name}`, async () => {
        await api(`reviewers/${p.id}/active`, { active: !p.active });
        await showOwner(me);
      }));
    }
    return row('td', [p.name, p.role, String(p.passkeys), p.active ? 'Active' : 'Turned off', actions]);
  }));
  $('log').replaceChildren(...log.map((l) => {
    const li = document.createElement('li');
    const by = l.by && l.by !== l.name ? ` by ${l.by}` : '';
    li.textContent = `${new Date(l.at).toLocaleString()}: ${l.name} ${EVENTS[l.event]}${by}`;
    return li;
  }));
}

async function show() {
  const me = await api('me').catch((error) => {
    if (error.status !== 401) say('The server does not answer. Is it running?');
    return null;
  });
  $('out').hidden = !!me;
  $('in').hidden = !me;
  $('owner').hidden = me?.role !== 'owner';
  $('newcode').hidden = true;
  if (!me) return;
  $('who').textContent = `${me.name}, ${me.role}`;
  if (me.role === 'owner') await showOwner(me);
}

on('login', 'click', async () => {
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(await api('login/options', {}));
  const credential = await navigator.credentials.get({ publicKey });
  await api('login', { credential: credential.toJSON() });
  await show();
});
on('setup', 'submit', async () => {
  const code = $('code').value.trim();
  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(await api('passkeys/options', { code }));
  const credential = await navigator.credentials.create({ publicKey });
  await api('passkeys', { code, credential: credential.toJSON() });
  $('code').value = '';
  await show();
});
on('logout', 'click', async () => { await api('logout', {}); await show(); });
on('add', 'submit', async () => {
  const name = $('name').value.trim();
  const { setup_code: code } = await api('reviewers', { name, role: $('role').value });
  $('name').value = '';
  await show();
  showCode(name, code);
});

if (window.PublicKeyCredential?.parseRequestOptionsFromJSON) run(show);
else say('This browser is too old for passkeys. Update it, or use a newer one.');
