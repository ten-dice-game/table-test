// Shows "a table is open" alerts, takes them away once the table has closed, and opens the table when one is tapped.
// It does nothing else: pages still load from the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json().data || {}; } catch (x) {}
  const gid = /^[a-z0-9]{5}$/.test(d.gid) ? d.gid : '';
  // The table closed: take its alert away and show nothing. Only sent to browsers that allow that (see alerts.js); an iPhone would switch alerts off for it.
  if (/^[a-z0-9]{5}$/.test(d.closed)) return e.waitUntil(drop(g => g === d.closed));
  e.waitUntil(self.registration.showNotification(d.title || '10 Dice', { body: d.body || 'A table is open.', icon: 'icon-512.png', tag: 'table-' + gid, data: { gid } })
    // A new alert also clears old ones whose table has closed. On an iPhone that is the only chance while the game itself is shut.
    .then(() => typeof d.open === 'string' && drop(g => g !== gid && !d.open.split(',').includes(g))).catch(() => {}));
});
async function drop(gone) { for (const n of await self.registration.getNotifications()) if (n.data && n.data.gid && gone(n.data.gid)) n.close(); }
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const gid = e.notification.data && e.notification.data.gid, url = self.registration.scope + (gid ? '#t-' + gid : '');
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window' })).filter(c => c.url.startsWith(self.registration.scope));
    const same = open.find(c => c.url === url), idle = open.find(c => !c.url.includes('#t-')); // never pull someone out of a game
    if (same) return same.focus();
    if (idle) { try { await idle.focus(); return await idle.navigate(url); } catch (x) {} }
    return self.clients.openWindow(url);
  })());
});
