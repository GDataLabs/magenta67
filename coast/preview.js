import { styleDrive } from './drive.js?v=19';
import { installSteering } from './handling.js?v=19';
import { phoneDefaults } from './mobile.js?v=19';

const loading = document.querySelector('#loading');
const sound = document.querySelector('#sound');
const expand = document.querySelector('#expand');
const start = document.querySelector('#ld-go');

// This game keeps its saves apart from the original's (now at classic/).
// Never change Storage.prototype.
//
// Someone who only ever played the original arrives here with a career and a
// car already, so the first visit starts from a copy of them. The original's
// saves stay as they were. A career already begun here is never touched. Its
// graphics settings aren't copied, as they were tuned for the other look.
function bringProgress(disk, prefix) {
  const done = prefix + 'm67-moved';
  if (disk.getItem(done)) return;
  try {
    if (!disk.getItem(prefix + 'm67-profile') && !disk.getItem(prefix + 'm67-career')) {
      const skip = /^m67-(gfx|lite|ups|fps|simple|hitch|save|moved|ghost)/;
      for (const k of Object.keys(disk)) {
        if (k.startsWith('m67-') && !skip.test(k) && disk.getItem(prefix + k) === null) disk.setItem(prefix + k, disk.getItem(k));
      }
    }
    disk.setItem(done, '1');
  } catch (err) { console.warn('Progress not copied', err); }
}

function isolateSaves() {
  let disk;
  try { disk = window.localStorage; } catch { return; } // Storage disabled by browser.
  const prefix = 'sunset-coast:';
  bringProgress(disk, prefix);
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

// Share just the site and the room code, never a guest's query parameters.
// Embedded hosts keep their own invite mechanism.
async function copyCoastInvite() {
  const link = new URL('../', import.meta.url);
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
  // Import only the shared interface and styles from the original's page.
  // This page has its own copy of its service-worker registration.
  const response = await fetch('classic/');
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
