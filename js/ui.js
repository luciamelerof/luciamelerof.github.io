// ui.js — Utilidades de interfaz compartidas: tema, iconos, avisos y foco.

const CLAVE_TEMA = 'agenda.tema';
const consultaOscuro = matchMedia('(prefers-color-scheme: dark)');
const NS_SVG = 'http://www.w3.org/2000/svg';

// -----------------------------------------------------------------------------
// Tema claro / oscuro
// -----------------------------------------------------------------------------

/** Devuelve el tema que se ve ahora mismo: 'light' o 'dark'. */
function temaActual() {
  const elegido = document.documentElement.dataset.theme;
  if (elegido) return elegido;
  return consultaOscuro.matches ? 'dark' : 'light';
}

/**
 * Conecta el botón de tema.
 * El botón tiene aria-label fijo ("Modo oscuro") y aria-pressed indica si está activo.
 */
export function iniciarTema(boton) {
  const actualizarBoton = () => {
    const oscuro = temaActual() === 'dark';
    boton.setAttribute('aria-pressed', String(oscuro));
    // En oscuro se muestra el sol (para volver a claro) y viceversa
    boton.querySelector('use').setAttribute('href', `assets/icons.svg#${oscuro ? 'sun' : 'moon'}`);
  };

  boton.addEventListener('click', () => {
    const nuevo = temaActual() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nuevo;
    try {
      localStorage.setItem(CLAVE_TEMA, nuevo);
    } catch {
      // Si localStorage no está disponible, el cambio dura hasta recargar
    }
    actualizarBoton();
  });

  // Si cambia el tema del sistema y no hay elección manual, se actualiza el icono
  consultaOscuro.addEventListener('change', actualizarBoton);
  actualizarBoton();
}

// -----------------------------------------------------------------------------
// Creación de nodos
// -----------------------------------------------------------------------------

/** Crea un elemento con clase y texto opcionales. */
export function crear(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

/** Icono del sprite de Lucide, oculto para lectores de pantalla. */
export function icono(nombre) {
  const svg = document.createElementNS(NS_SVG, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS_SVG, 'use');
  use.setAttribute('href', `assets/icons.svg#${nombre}`);
  svg.append(use);
  return svg;
}

/** Botón cuadrado con solo un icono (con su etiqueta accesible). */
export function botonIcono(nombre, etiqueta, clases = '') {
  const boton = crear('button', `btn btn--fantasma btn--icono ${clases}`.trim());
  boton.type = 'button';
  boton.setAttribute('aria-label', etiqueta);
  boton.append(icono(nombre));
  return boton;
}

// -----------------------------------------------------------------------------
// Avisos (toasts)
// -----------------------------------------------------------------------------

/**
 * Muestra un aviso breve abajo. Opcionalmente con un botón de acción
 * (por ejemplo "Deshacer"). La región tiene role="status", así que los
 * lectores de pantalla lo anuncian.
 */
export function aviso(mensaje, { accion, alPulsar, error = false } = {}) {
  // Si hay un diálogo abierto, el resto de la página está bloqueada (inert):
  // el aviso se muestra dentro del diálogo de más arriba para poder pulsarlo
  const modal = [...document.querySelectorAll('dialog[open]')].pop();
  const region = (modal ?? document.body).querySelector(':scope > .avisos');
  const nodo = crear('div', `aviso${error ? ' aviso--error' : ''}`);
  nodo.append(crear('span', '', mensaje));

  if (accion) {
    const boton = crear('button', 'aviso__accion', accion);
    boton.type = 'button';
    boton.addEventListener('click', () => {
      alPulsar();
      nodo.remove();
    });
    nodo.append(boton);
  }

  region.append(nodo);
  setTimeout(() => nodo.remove(), 6000);
}

// -----------------------------------------------------------------------------
// Foco
// -----------------------------------------------------------------------------

/**
 * Ejecuta una función que vuelve a pintar partes de la página y, al terminar,
 * devuelve el foco al mismo control (los controles marcados con data-foco).
 * Así, por ejemplo, marcar una tarea no saca el foco al teclado.
 */
export function conservarFoco(repintar) {
  const activo = document.activeElement;
  const clave = activo?.dataset?.foco;
  const zona = activo?.closest('[data-zona]')?.dataset.zona;

  repintar();

  if (!clave || !zona) return;
  const selector = `[data-zona="${zona}"] [data-foco="${CSS.escape(clave)}"]`;
  document.querySelector(selector)?.focus();
}
