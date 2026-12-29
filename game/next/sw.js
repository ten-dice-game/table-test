// Shows "a table is open" alerts and opens the table when one is tapped. It does nothing else: pages still load from the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json().data || {}; } catch (x) {}
  const gid = /^[a-z0-9]{5}$/.test(d.gid) ? d.gid : '';
  e.waitUntil(self.registration.showNotification(d.title || '10 Dice', { body: d.body || 'A table is open.', icon: 'icon-512.png', tag: 'table-' + gid, data: { gid } }));
});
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
