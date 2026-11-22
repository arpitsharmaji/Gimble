import { html, raw, api, state, setAuth, clearAuth, refreshMe, openModal, closeModal, toast, actions, submits, formObj, $, confirmBox } from './core.js';

const adultCutoff = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10); };

const pwField = (id, name, ac, ph = '', extra = '') => html`<div class="pw"><input class="field" id="${id}" name="${name}" type="password" autocomplete="${ac}" placeholder="${ph}" ${extra ? raw(extra) : ''} required><button type="button" class="pw-eye" data-action="pw-toggle" aria-label="Show password">👁</button></div>`;
const logoHead = html`<img class="m-logo" src="/logo-sm.png" alt="Gimble" width="56" height="46">`;

export function openAuth(mode = 'login', heading) {
  if (mode === 'register') return openRegister(heading);
  if (mode === 'forgot') return openForgot();
  openModal(html`
    <div class="m-top">${logoHead}<span class="badge">18+ MEMBERS ONLY</span></div>
    <h2>${heading || 'Welcome back'}</h2><p class="muted nom">Log in to continue to Gimble.</p>
    <form data-submit="login" class="stack">
      <label class="lbl" for="l-email">Email</label>
      <input class="field" id="l-email" name="email" type="email" autocomplete="email" required>
      <label class="lbl" for="l-pw">Password</label>
      ${pwField('l-pw', 'password', 'current-password')}
      <button class="btn primary block" type="submit">Log in</button>
    </form>
    <p class="small center"><button class="link" data-action="auth-forgot">Forgot password?</button></p>
    <div class="auth-switch"><span>New to Gimble?</span><button type="button" class="btn primary block big" data-action="auth-register">Create a free account</button></div>
    ${state.meta && state.meta.demo_accounts ? raw(`<p class="notice">Demo accounts: <code>demo@gimble.local</code> (customer), <code>aanya@gimble.local</code> (partner) - password <code>DemoPass123!</code></p>`) : ''}`, { label: 'Log in' });
}

function openRegister(heading) {
  openModal(html`
    <div class="m-top">${logoHead}<span class="badge">18+ MEMBERS ONLY</span></div>
    <h2>${heading || 'Create your account'}</h2>
    <form data-submit="register" class="stack">
      <div class="role-cards" role="radiogroup" aria-label="Account type">
        <label><input type="radio" name="role" value="customer" checked><span><b>🔍 Hire</b><small>Find a companion</small></span></label>
        <label><input type="radio" name="role" value="partner"><span><b>🌟 Get hired</b><small>Become a partner</small></span></label>
      </div>
      <label class="lbl" for="r-name">Full name</label><input class="field" id="r-name" name="name" required minlength="2" maxlength="80" autocomplete="name">
      <label class="lbl" for="r-email">Email</label><input class="field" id="r-email" name="email" type="email" required autocomplete="email">
      <label class="lbl" for="r-pw">Password</label>${pwField('r-pw', 'password', 'new-password', '8+ characters, letters and numbers', 'minlength="8"')}<div class="meter"><i id="r-meter"></i></div><small class="muted" id="r-pw-hint">Use 8+ characters with letters and numbers.</small>
      <div class="grid2">
        <div><label class="lbl" for="r-dob">Date of birth</label><input class="field" id="r-dob" name="dob" type="date" required max="${adultCutoff()}"><small class="muted" id="r-dob-hint">You must be 18 or older.</small></div>
        <div><label class="lbl" for="r-gender">Gender (optional)</label><select class="field" id="r-gender" name="gender"><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="non-binary">Non-binary</option><option value="other">Other</option></select></div>
      </div>
      <label class="lbl" for="r-city">City</label><input class="field" id="r-city" name="city" required minlength="2" placeholder="e.g. Gurugram" autocomplete="address-level2">
      <label class="check"><input type="checkbox" name="accept_terms" required> <span>I am 18 or older and agree to the <a href="#/terms" data-action="close-modal">Terms</a>, <a href="#/privacy" data-action="close-modal">Privacy Policy</a> and <a href="#/standards" data-action="close-modal">Community Standards</a>. I understand Gimble is for non-sexual, public companionship only.</span></label>
      <button class="btn primary block" type="submit">Create account</button>
    </form>
    <div class="auth-switch"><span>Already have an account?</span><button type="button" class="btn ghost block" data-action="auth-login">Log in</button></div>`, { label: 'Create account' });
}

function openForgot() {
  openModal(html`<h2>Reset your password</h2><p class="muted">Enter your email and we'll send a reset link.</p>
    <form data-submit="forgot" class="stack"><label class="lbl" for="f-email">Email</label><input class="field" id="f-email" name="email" type="email" required>
    <button class="btn primary block" type="submit">Send reset link</button></form><div id="forgot-out"></div>
    <p class="small center"><button class="link" data-action="auth-login">Back to log in</button></p>`, { label: 'Reset password' });
}

function afterLogin(data) {
  setAuth(data);
  closeModal();
  toast(`Welcome${data.user.name ? ', ' + data.user.name.split(' ')[0] : ''}!`, 'ok');
  const next = state.after; state.after = null;
  refreshMe().then(async () => {
    if (data.user.role === 'admin') { location.hash = '#/admin'; return; }
    if (next) {                                   // the person was mid-action (save / book / message): that's a Hire action
      if (state.me.role === 'partner') { try { const r = await api('/auth/switch-mode', { method: 'POST', body: { mode: 'hire' } }); setAuth({ access_token: state.token, user: r.user }); } catch { /* keep going */ } }
      next(); return;
    }
    if (data.__existing) openModePicker();        // every login: choose Hire or Get hired
    else location.hash = data.user.role === 'partner' ? '#/dashboard' : '#/setup';   // new account: finish the profile first
  });
}

/** Hire (find a companion) or Get hired (become a partner): one account, two sides. */
export function openModePicker() {
  const me = state.me; if (!me || me.role === 'admin') return;
  const m = me.modes || {};
  const hint = (k) => !m[k] || !m[k].complete ? 'Set up your profile' : m[k].status === 'pending' ? 'Profile under review' : 'Ready';
  openModal(html`<div class="m-top">${logoHead}</div><h2>What would you like to do?</h2><p class="muted nom">You can switch any time from the top bar.</p>
    <div class="mode-cards">
      <button type="button" class="mode-card ${me.role === 'customer' ? 'on' : ''}" data-action="pick-mode" data-mode="hire"><span class="mc-ico">🔍</span><b>Hire</b><small>Find a companion for coffee, films, events and more</small><em>${hint('hire')}</em></button>
      <button type="button" class="mode-card ${me.role === 'partner' ? 'on' : ''}" data-action="pick-mode" data-mode="hired"><span class="mc-ico">🌟</span><b>Get hired</b><small>Become a partner and meet customers who want company</small><em>${hint('hired')}</em></button>
    </div>`, { label: 'Choose a mode' });
}
async function goMode(mode) {
  const need = mode === 'hired' ? 'partner' : 'customer';
  try {
    if (state.me.role !== need) { const r = await api('/auth/switch-mode', { method: 'POST', body: { mode } }); setAuth({ access_token: state.token, user: r.user }); }
    closeModal();
    const m = state.me.modes;
    location.hash = mode === 'hire' ? (m.hire.complete ? '#/browse' : '#/setup') : (m.hired.complete ? '#/browse' : '#/dashboard');
  } catch (e) { toast(e.message, 'error'); }
}
actions['switch-mode'] = () => openModePicker();
actions['pick-mode'] = el => goMode(el.dataset.mode);

actions['auth-login'] = () => openAuth('login');
actions['auth-register'] = () => openAuth('register');
actions['auth-forgot'] = () => openAuth('forgot');

submits.login = async f => {
  const data = await api('/auth/login', { method: 'POST', body: formObj(f) });
  data.__existing = true;
  afterLogin(data);
};
submits.register = async f => {
  const b = formObj(f); b.accept_terms = !!b.accept_terms;
  const data = await api('/auth/register', { method: 'POST', body: b });
  afterLogin(data);
  if (data.dev_verify_link) toast('Dev mode: email isn\'t configured - open the verification link from Account.', 'info');
  if (data.dev_verify_link) sessionStorage.setItem('dev_verify_link', data.dev_verify_link);
};
submits.forgot = async f => {
  const r = await api('/auth/forgot-password', { method: 'POST', body: formObj(f) });
  $('#forgot-out').innerHTML = html`<p class="notice ok">${r.message}</p>${r.dev_reset_link ? raw(`<p class="notice">Dev mode (no email server): <a href="${encodeURI(r.dev_reset_link)}" data-action="close-modal">open reset link</a></p>`) : ''}`.s;
};

actions.logout = async () => {
  clearAuth(); closeModal(); toast('Logged out'); location.hash = '#/';
};

// ---------- pages reached from email links ----------
export async function verifyPage(root, token) {
  root.innerHTML = '<div class="page narrow"><p class="muted">Verifying your email…</p></div>';
  try {
    await api('/auth/verify-email', { method: 'POST', body: { token } });
    root.innerHTML = html`<div class="page narrow center"><h1>Email verified ✓</h1><p class="muted">Thanks - your email is confirmed.</p><a class="btn primary" href="#/">Continue to Gimble</a></div>`.s;
    refreshMe();
  } catch (e) {
    root.innerHTML = html`<div class="page narrow center"><h1>Link problem</h1><p class="muted">${e.message}</p><a class="btn primary" href="#/">Back home</a></div>`.s;
  }
}

export function resetPage(root, token) {
  root.innerHTML = html`<div class="page narrow"><h1>Choose a new password</h1><form data-submit="reset" class="stack"><input type="hidden" name="token" value="${token}">
    <label class="lbl" for="np">New password</label><input class="field" id="np" name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="8+ characters, letters and numbers">
    <button class="btn primary block" type="submit">Update password</button></form></div>`.s;
}
submits.reset = async f => {
  await api('/auth/reset-password', { method: 'POST', body: formObj(f) });
  toast('Password updated. Please log in.', 'ok');
  location.hash = '#/'; openAuth('login');
};

actions['pw-toggle'] = el => { const i = el.parentElement.querySelector('input'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.textContent = show ? '🙈' : '👁'; el.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); };
document.addEventListener('input', e => {
  if (e.target.id === 'r-pw') {
    const v = e.target.value; let s = 0; if (v.length >= 8) s++; if (v.length >= 12) s++; if (/[A-Za-z]/.test(v) && /\d/.test(v)) s++; if (/[^A-Za-z0-9]/.test(v)) s++;
    const m = $('#r-meter'), h = $('#r-pw-hint'); m.style.width = (v ? Math.max(12, s * 25) : 0) + '%'; m.dataset.s = String(s);
    h.textContent = !v ? 'Use 8+ characters with letters and numbers.' : s <= 1 ? 'Weak - add length, letters and numbers' : s === 2 ? 'Okay - a bit longer is better' : s === 3 ? 'Good' : 'Strong 💪';
  }
  if (e.target.id === 'r-dob') {
    const d = new Date(e.target.value), h = $('#r-dob-hint'); if (isNaN(d)) return;
    const n = new Date(); let age = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) age--;
    h.textContent = age >= 18 ? `You're ${age} ✓` : 'You must be 18 or older to join.'; h.style.color = age >= 18 ? '' : '#ff8a8a';
  }
});
