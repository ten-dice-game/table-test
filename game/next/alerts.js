// "A table is open" alerts. Each phone chooses for itself. The messages are sent by alerts-sender (a Google Apps Script).
import { env } from './net.js?v=1.1.1';
import { firebaseConfig, alertsUrl } from './config.js?v=1.1.1';
const FLAG = `td-alerts-${env}`, DEV = 'td-device';
const local = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} } };
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const slot = net => `alerts/${net.uid}/${device()}`;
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
const save = async (net, t) => { await net.set(slot(net), { token: t, at: net.stamp }); local.set(FLAG, net.uid); };

// Has to run straight from a tap, or phones refuse to ask for permission.
export async function turnOn(net) {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await save(net, await token(net)); return true;
}
export async function turnOff(net) { local.set(FLAG, ''); await net.set(slot(net), null); }
// A phone's address for alerts can change, so save it again on each visit.
export async function refresh(net) { if (state(net) === 'on') { try { await save(net, await token(net)); } catch (e) {} } }
// The sender checks the table itself, and sends one alert per table.
export function announce(gid) {
  if (alertsUrl) fetch(alertsUrl, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ env, gid }) }).catch(() => {});
}
