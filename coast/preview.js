import { styleDrive } from './drive.js?v=12';
import { installSteering } from './handling.js?v=12';
import { phoneDefaults } from './mobile.js?v=12';

const loading = document.querySelector('#loading');
const sound = document.querySelector('#sound');
const expand = document.querySelector('#expand');
const start = document.querySelector('#ld-go');

// Only this document uses a separate save slot. Never change Storage.prototype
// or copy a player ID, car, or progress from the main game.
function isolateSaves() {
  let disk;
  try { disk = window.localStorage; } catch { return; } // Storage disabled by browser.
  const prefix = 'sunset-coast:';
  const keys = () => Object.keys(disk).filter(k => k.startsWith(prefix));
  Object.defineProperty(window, 'localStorage', { value: {
    getItem: k => disk.getItem(prefix + k) ?? (Object.hasOwn(phoneDefaults,k) ? phoneDefaults[k] : null),
    setItem: (k, v) => disk.setItem(prefix + k, v),
    removeItem: k => disk.removeItem(prefix + k),
    get length() { return keys().length; },
    key: i => keys()[i]?.slice(prefix.length) ?? null,
    clear: () => keys().forEach(k => disk.removeItem(k))
  } });
}

// The original game's offline cache can hold an earlier copy of /coast/.
// Share just this release's version and the room code, never a guest's
// query parameters. Embedded hosts keep their own invite mechanism.
async function copyCoastInvite() {
  const module = new URL(import.meta.url);
  const link = new URL('./',module);
  link.search = module.search;
  link.hash = 'room=' + this.code;
  try {
    await navigator.clipboard.writeText(link.href);
    this.setStatus('Invite link copied · ' + link.href);
  } catch {
    this.setStatus('Invite link · ' + link.href);
  }
}

// The original game starts on any pointer or key. Allow the corner buttons
// to be used before starting, including with Tab, Space and Enter.
loading.querySelector('.utilities').addEventListener('pointerdown', e => e.stopPropagation());
window.addEventListener('keydown', e => {
  if (loading.hidden || ![sound, expand, start].includes(e.target)) return;
  if (e.key === 'Enter' || e.key === ' ') e.stopImmediatePropagation();
}, true);
start.addEventListener('click', () => {
  if (window.__game?.goWaiting) window.__game.startDriving();
});
function label(button, text) {
  button.title = text;
  button.setAttribute('aria-label', text);
}
sound.onclick = () => {
  const muted = sound.getAttribute('aria-pressed') === 'false';
  sound.setAttribute('aria-pressed', String(muted));
  label(sound, muted ? 'Enable sound' : 'Mute sound');
  if (window.Sound) {
    window.Sound.init();
    window.Sound.setOn(!muted);
  }
};
expand.hidden = !document.fullscreenEnabled;
expand.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (err) { console.warn('Fullscreen unavailable', err); }
};
document.addEventListener('fullscreenchange', () => {
  label(expand, document.fullscreenElement ? 'Exit full screen' : 'Full screen');
});

async function boot() {
  isolateSaves();
  // Import only the shared interface and styles. The main page's scripts
  // (including its service-worker registration) stay in the original page.
  const response = await fetch('index.html');
  if (!response.ok) throw new Error('Game layout unavailable');
  const shell = new DOMParser().parseFromString(await response.text(), 'text/html');
  const app = shell.querySelector('#app');
  app.querySelectorAll('script').forEach(node => node.remove());
  app.querySelector('#loading').remove();
  const theme = document.querySelector('link[rel=stylesheet]');
  theme.before(...shell.querySelectorAll('style'), shell.querySelector('meta[name=m67-build]'));
  document.body.append(app);
  app.append(loading);
  const ready = new MutationObserver(() => {
    if (!window.__game) return;
    ready.disconnect();
    start.replaceChildren(document.querySelector('#start-label').content.cloneNode(true));
    if (sound.getAttribute('aria-pressed') === 'true') window.Sound.setOn(false);
    installSteering(window.__game.player,window.Split);
    if (!window.__race.CG.on) window.__online.copyLink = copyCoastInvite;
    styleDrive(window.__game, window.__dbg);
  });
  ready.observe(loading, { attributes: true, attributeFilter: ['class', 'hidden'] });
  await import(new URL(shell.querySelector('script[type=module][src]').getAttribute('src'), document.baseURI));
}

boot().catch(err => {
  console.error(err);
  loading.classList.add('err');
  document.querySelector('#ld-t').textContent = 'Could not load the game. Refresh to retry.';
});
