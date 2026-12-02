// festivos.js — Festivos nacionales, de Andalucía y de Granada (data/festivos.json).

import { crear } from './ui.js';

let festivos = {};

/** Descarga la lista. Si falla, simplemente no se marcan festivos. */
export async function cargarFestivos() {
  try {
    const respuesta = await fetch('data/festivos.json', { cache: 'no-cache' });
    if (!respuesta.ok) throw new Error(respuesta.status);
    festivos = (await respuesta.json()).festivos ?? {};
  } catch (error) {
    console.warn('No se pudieron cargar los festivos:', error);
  }
}

/** { nombre, ambito } o null. */
export function festivo(iso) {
  return festivos[iso] ?? null;
}

/** Marca el día como festivo en el calendario (clase para el fondo). */
export function decorarFestivo(iso, boton) {
  if (festivo(iso)) boton.classList.add('es-festivo');
}

/** Nombre del festivo dentro de la celda del mes o del día de la semana. */
export function pintarFestivo(iso, contenedor) {
  const f = festivo(iso);
  if (f) contenedor.append(crear('span', 'festivo-nombre', f.nombre));
}

/** Texto extra para la etiqueta accesible: ', festivo: Navidad'. */
export function describirFestivo(iso) {
  const f = festivo(iso);
  return f ? `, festivo: ${f.nombre}` : '';
}
