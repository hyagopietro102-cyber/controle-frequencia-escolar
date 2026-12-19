// Somente para apresentar lembretes em navegadores que exigem Service Worker.
// Não monitora eventos em segundo plano e não intercepta requisições.
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    const open = clients.find(client => new URL(client.url).origin === self.location.origin)
    return open ? open.focus() : self.clients.openWindow('/')
  }))
})
