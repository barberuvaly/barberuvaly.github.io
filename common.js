const N = window.NASTAVENI || {};
const BASE = location.pathname.replace(/[^/]*$/, '');
const $ = id => document.getElementById(id);
const DNY_KR = ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'];
const DNY = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];

async function api(akce, data) {
  const res = await fetch(N.API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ akce }, data || {})) });
  const j = await res.json();
  if (!j.ok) throw new Error(j.chyba || 'Chyba serveru');
  return j.data;
}

function el(tag, props, ...deti) {
  const e = document.createElement(tag);
  Object.assign(e, props || {});
  deti.forEach(d => { if (d != null && d !== false) e.append(d); });
  return e;
}

function denZData(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
function hezkeDatum(s) { const [, m, d] = s.split('-').map(Number); return DNY[denZData(s)] + ' ' + d + '. ' + m + '.'; }
function konecCasu(cas, minut) {
  const [h, m] = cas.split(':').map(Number); const t = h * 60 + m + minut;
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}

let toastTimer;
function toast(text) {
  let t = document.querySelector('.toast');
  if (!t) { t = el('div', { className: 'toast' }); document.body.append(t); }
  t.textContent = text; t.classList.remove('skryte');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('skryte'), 3500);
}

function ulozeno(k, vychozi) { try { return JSON.parse(localStorage.getItem(k)) ?? vychozi; } catch (e) { return vychozi; } }
function uloz(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

/* ---------- notifikace (OneSignal) ---------- */
let OS_INST = null;
const pushPripraven = (() => {
  const appId = N.ONESIGNAL_APP_ID;
  if (!appId || /^VLOZ/.test(appId)) return Promise.resolve(null);
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), 15000);
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async OS => {
      try {
        await OS.init({
          appId,
          safari_web_id: N.SAFARI_WEB_ID,
          serviceWorkerPath: BASE.slice(1) + 'OneSignalSDKWorker.js',
          serviceWorkerParam: { scope: BASE },
          allowLocalhostAsSecureOrigin: true
        });
        OS_INST = OS;
        resolve(OS);
      } catch (e) { console.error(e); resolve(null); }
      clearTimeout(timer);
    });
    const s = document.createElement('script');
    s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    s.defer = true;
    document.head.append(s);
  });
})();

function pushPodporovan() {
  try { return !!(OS_INST && OS_INST.Notifications.isPushSupported()); } catch (e) { return false; }
}

// Volat přímo z kliknutí (iPhone chce povolení jen po akci uživatele)
async function ziskejPushId() {
  const OS = OS_INST;
  if (!OS || !pushPodporovan()) return '';
  try {
    if (!OS.Notifications.permission) await OS.Notifications.requestPermission();
    if (!OS.Notifications.permission) return '';
    if (!OS.User.PushSubscription.optedIn) await OS.User.PushSubscription.optIn();
    for (let i = 0; i < 25; i++) {
      const id = OS.User.PushSubscription.id;
      if (id && OS.User.PushSubscription.optedIn) return id;
      await new Promise(r => setTimeout(r, 400));
    }
  } catch (e) { console.error(e); }
  return '';
}

/* ---------- instalace na plochu ---------- */
const jeIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const jeNaPlose = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let instalacniPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalacniPrompt = e; document.dispatchEvent(new Event('lze-instalovat')); });
