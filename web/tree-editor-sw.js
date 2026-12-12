// Expose browser-local exports to Nova Editor's same-origin GLB importer.
self.onfetch = event => {
  const url = new URL(event.request.url)
  if (url.origin === self.location.origin && url.href.startsWith(new URL('edit/',self.registration.scope).href))
    event.respondWith(caches.open('nova-tree-edits').then(async cache =>
      await cache.match(event.request) || new Response('Expired tree',{status:404})))
}
