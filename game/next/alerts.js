// "A table is open" alerts. Each phone chooses for itself. The messages are sent by alerts-sender (a Google Apps Script).
import { env } from './net.js?v=1.1.8';
import { firebaseConfig, alertsUrl } from './config.js?v=1.1.8';
const FLAG = `td-alerts-${env}`, DEV = 'td-device';
const local = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} } };
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
// Chrome, Edge and the like let the sender clear an alert without showing a new one. iPhones, Safari and Firefox punish that by
// switching alerts off, so they must never be sent one. The sender knows who is who by the start of the device's id.
const CLEARS = 'c1ea', clears = !ios && /Chrom(e|ium)\//.test(navigator.userAgent);
const slotId = () => { const d = device(); return clears ? CLEARS + d.slice(4) : d.startsWith(CLEARS) ? '0' + d.slice(1) : d; };
const slot = net => `alerts/${net.uid}/${slotId()}`, oldSlot = net => `alerts/${net.uid}/${device()}`;
function device() {
  let d = local.get(DEV);
  if (!d) local.set(DEV, d = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join(''));
  return d;
}

// 'none': not set up yet. 'home': an iPhone that needs the Home Screen first. 'no': this browser can't. 'blocked', 'off' or 'on'.
export function state(net) {
  if (!alertsUrl) return 'none';
  if (ios && !installed()) return 'home';
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return 'no';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && local.get(FLAG) === net.uid ? 'on' : 'off';
}

async function token(net) {
  await navigator.serviceWorker.register('./sw.js', { scope: './' });
  const reg = await navigator.serviceWorker.ready, M = await import(`${net.lib}firebase-messaging.js`);
  return M.getToken(M.getMessaging(net.app), { serviceWorkerRegistration: reg });
}
const save = async (net, t) => { await net.set(slot(net), { token: t, at: net.stamp }); local.set(FLAG, net.uid); if (oldSlot(net) !== slot(net)) await net.set(oldSlot(net), null).catch(() => {}); };

// Has to run straight from a tap, or phones refuse to ask for permission.
export async function turnOn(net) {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await save(net, await token(net)); return true;
}
export async function turnOff(net) { local.set(FLAG, ''); await net.set(slot(net), null); if (oldSlot(net) !== slot(net)) await net.set(oldSlot(net), null); }
// A phone's address for alerts can change, so save it again on each visit.
export async function refresh(net) { if (state(net) === 'on') { try { await save(net, await token(net)); } catch (e) {} } }
// The sender checks the table itself, and sends one alert per table.
export function announce(gid) {
  if (alertsUrl) fetch(alertsUrl, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ env, gid }) }).catch(() => {});
}
// The sender checks that the table really closed, then clears its alert where the phone allows it.
export function closed(gid) {
  if (alertsUrl) fetch(alertsUrl, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ env, gid, closed: true }) }).catch(() => {});
}
// Clears alerts still waiting on this device whose table has closed. Runs whenever the game is opened or comes back, which is what iPhones need.
export async function tidy(net) {
  try {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration(); if (!reg || !reg.getNotifications) return;
    for (const n of await reg.getNotifications()) { const gid = n.data && n.data.gid; if (gid && (await net.get(`games/${gid}/open`)) !== true) n.close(); }
  } catch (e) {}
}
