// sw.js — Service worker: hace que la agenda funcione sin conexión.
//
// Estrategia "primero la red": si hay conexión, siempre se descarga la versión
// más reciente (y se guarda una copia); si no la hay o tarda demasiado, se usa
// la copia guardada. Así nunca ves una versión vieja cuando estás online,
// y offline tienes la última web y los últimos datos de commits.
//
// Al cambiar la lista de archivos, sube VERSION para limpiar la caché antigua.

const VERSION = 'agenda-v4';
const ESPERA_RED_MS = 4000; // tras 4 s sin respuesta se usa la copia

// Lo imprescindible para arrancar offline desde la primera visita
const ARCHIVOS_BASE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/variables.css',
  'css/base.css',
  'css/layout.css',
  'css/components.css',
  'js/main.js',
  'js/fechas.js',
  'js/calendario.js',
  'js/almacenamiento.js',
  'js/entradas.js',
  'js/vista-entradas.js',
  'js/formulario.js',
  'js/panel-dia.js',
  'js/markdown.js',
  'js/github.js',
  'js/vista-github.js',
  'js/festivos.js',
  'js/lenguaje-natural.js',
  'js/paleta.js',
  'js/atajos.js',
  'js/ics.js',
  'js/ui.js',
  'assets/icons.svg',
  'assets/fonts/fraunces-latin-full-normal.woff2',
  'assets/fonts/fraunces-latin-full-italic.woff2',
  'assets/fonts/instrument-sans-latin-wght-normal.woff2',
  'assets/fonts/ibm-plex-mono-latin-400-normal.woff2',
  'assets/fonts/ibm-plex-mono-latin-500-normal.woff2',
  'assets/pwa/icono-192.png',
  'data/festivos.json',
];

// Instalación: se guardan los archivos base
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ARCHIVOS_BASE))
      .then(() => self.skipWaiting()), // la versión nueva entra sin esperar
  );
});

// Activación: se borran las cachés de versiones anteriores
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(nombres.filter((n) => n.startsWith('agenda-v') && n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Peticiones: primero la red, si falla la copia
self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  const url = new URL(request.url);

  // Solo GET y solo de esta misma web (GitHub, Moodle... no se tocan)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Este SW está en la raíz, así que su zona es todo el dominio. La agenda demo
  // (/agenda-demo/) es otra app con su propio SW: no se toca, para no servirle
  // nunca la portada de esta web como respaldo.
  if (url.pathname.startsWith('/agenda-demo/') || url.pathname === '/agenda-demo') return;

  evento.respondWith(primeroLaRed(request));
});

async function primeroLaRed(request) {
  const cache = await caches.open(VERSION);

  try {
    const respuesta = await conLimiteDeTiempo(fetch(request), ESPERA_RED_MS);
    if (respuesta.ok) cache.put(clave(request), respuesta.clone());
    return respuesta;
  } catch {
    const copia = await cache.match(clave(request));
    if (copia) return copia;
    // Navegación sin copia: al menos la página principal
    if (request.mode === 'navigate') {
      const inicio = await cache.match('./');
      if (inicio) return inicio;
    }
    return new Response('Sin conexión', { status: 503, statusText: 'Sin conexión' });
  }
}

/** Ignora los parámetros (?accion=nueva) para que se reutilice la misma copia. */
function clave(request) {
  const url = new URL(request.url);
  url.search = '';
  return url.href;
}

function conLimiteDeTiempo(promesa, ms) {
  return new Promise((resolver, rechazar) => {
    const temporizador = setTimeout(() => rechazar(new Error('Tiempo agotado')), ms);
    promesa.then(
      (valor) => { clearTimeout(temporizador); resolver(valor); },
      (error) => { clearTimeout(temporizador); rechazar(error); },
    );
  });
}
