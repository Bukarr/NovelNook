// Service Worker for NovelNook PWA - Single Folder Version
const CACHE_NAME = 'novelnook-v2.0.0';
const DYNAMIC_CACHE = 'novelnook-dynamic-v1.0.0';

// Assets to cache immediately on install
const STATIC_ASSETS = [
  './',  // Current directory
  './index.html',
  './manifest.json',
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0-alpha1/dist/css/bootstrap.min.css',
  'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.8.1/font/bootstrap-icons.css',
  'https://cdn.jsdelivr.net/npm/chart.js'
];

// Install event
self.addEventListener('install', event => {
  console.log('[Service Worker] Installing...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[Service Worker] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('[Service Worker] Installation complete');
        return self.skipWaiting();
      })
  );
});

// Activate event
self.addEventListener('activate', event => {
  console.log('[Service Worker] Activating...');
  
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cache => {
          if (cache !== CACHE_NAME && cache !== DYNAMIC_CACHE) {
            console.log('[Service Worker] Deleting old cache:', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => {
      console.log('[Service Worker] Activation complete');
      return self.clients.claim();
    })
  );
});

// Fetch event
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Skip non-GET requests
  if (request.method !== 'GET') return;
  
  // Handle API requests
  if (url.hostname.includes('gutendex.com') || 
      url.hostname.includes('gutenberg.org') ||
      url.hostname.includes('openlibrary.org') ||
      url.hostname.includes('covers.openlibrary.org')) {
    event.respondWith(handleApiRequest(request));
    return;
  }
  
  // Handle local requests (same origin)
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(request).then(response => {
        // Return cached version if available
        if (response) {
          return response;
        }
        
        // Otherwise fetch from network
        return fetch(request).then(response => {
          // Cache the response for future use
          if (response.status === 200) {
            const responseToCache = response.clone();
            caches.open(DYNAMIC_CACHE).then(cache => {
              cache.put(request, responseToCache);
            });
          }
          return response;
        }).catch(() => {
          // If both cache and network fail, return offline fallback
          if (request.headers.get('Accept').includes('text/html')) {
            return caches.match('./index.html');
          }
          return new Response('You are offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain' }
          });
        });
      })
    );
  } else {
    // For cross-origin requests (CDN resources), use cache-first
    event.respondWith(
      caches.match(request).then(response => {
        return response || fetch(request).then(fetchResponse => {
          // Cache CDN resources
          caches.open(DYNAMIC_CACHE).then(cache => {
            cache.put(request, fetchResponse.clone());
          });
          return fetchResponse;
        }).catch(() => {
          // Return placeholder for failed CDN requests
          if (request.url.includes('bootstrap.min.css')) {
            return new Response('', {
              status: 200,
              headers: { 'Content-Type': 'text/css' }
            });
          }
          return new Response('');
        });
      })
    );
  }
});

// Handle API requests with network-first strategy
function handleApiRequest(request) {
  return fetch(request)
    .then(response => {
      if (response.status === 200) {
        const responseToCache = response.clone();
        caches.open(DYNAMIC_CACHE).then(cache => {
          cache.put(request, responseToCache);
        });
      }
      return response;
    })
    .catch(() => {
      return caches.match(request).then(cachedResponse => {
        if (cachedResponse) {
          return cachedResponse;
        }
        
        // Return offline fallback for API requests
        if (request.url.includes('gutendex.com')) {
          return new Response(JSON.stringify({
            results: [
              {
                id: 1342,
                title: "Pride and Prejudice",
                authors: [{ name: "Jane Austen" }],
                formats: {},
                download_count: 10000
              },
              {
                id: 84,
                title: "Frankenstein",
                authors: [{ name: "Mary Shelley" }],
                formats: {},
                download_count: 8000
              }
            ]
          }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
        
        return new Response(JSON.stringify({ error: 'Offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      });
    });
}

// Push notification support
self.addEventListener('push', event => {
  const options = {
    body: event.data ? event.data.text() : 'New reading reminder!',
    icon: './icon-192x192.png',
    badge: './icon-96x96.png',
    vibrate: [100, 50, 100],
    data: {
      url: './'
    }
  };
  
  event.waitUntil(
    self.registration.showNotification('NovelNook', options)
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(event.notification.data.url)
  );
});

// Listen for messages from main thread
self.addEventListener('message', event => {
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});