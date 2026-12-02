// github.js — Lee los JSON que genera el GitHub Action en data/ y calcula
// commits por día, niveles del heatmap y rachas.
// No usa ningún token: solo descarga archivos estáticos de la propia web.

import * as F from './fechas.js';

const estado = {
  fase: 'cargando', // 'cargando' | 'ok' | 'sin-datos'
  meta: null,
  repos: [],
  dias: new Map(), // 'AAAA-MM-DD' → [commits]
};

async function leerJSON(ruta) {
  // no-cache: pregunta al servidor si hay versión nueva (los datos cambian cada 6 h)
  const respuesta = await fetch(ruta, { cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`${ruta} → ${respuesta.status}`);
  return respuesta.json();
}

/** Descarga meta, repos y los commits de todos los años. Nunca lanza errores. */
export async function cargarDatosGitHub() {
  try {
    const meta = await leerJSON('data/meta.json');
    const [repos, ...anios] = await Promise.all([
      leerJSON('data/repos.json').catch(() => []),
      // Si falta un año, se sigue con el resto
      ...meta.anios.map((anio) => leerJSON(`data/commits-${anio}.json`).catch(() => null)),
    ]);

    estado.meta = meta;
    estado.repos = Array.isArray(repos) ? repos : [];
    for (const anio of anios) {
      for (const [dia, commits] of Object.entries(anio?.dias ?? {})) {
        estado.dias.set(dia, commits);
      }
    }
    estado.fase = 'ok';
  } catch (error) {
    // Sin data/ (aún no ha corrido el Action) o sin conexión: estado vacío
    console.warn('No hay datos de GitHub:', error.message);
    estado.fase = 'sin-datos';
  }
}

/** 'cargando', 'ok' o 'sin-datos'. */
export function fase() {
  return estado.fase;
}

export function commitsDelDia(iso) {
  return estado.dias.get(iso) ?? [];
}

/** Nivel del heatmap (0-4) según los commits del día. */
export function nivelHeat(total) {
  if (total === 0) return 0;
  if (total <= 2) return 1;
  if (total <= 5) return 2;
  if (total <= 9) return 3;
  return 4;
}

export function repos() {
  return estado.repos;
}

/** Fecha (ISO completa) de la última vez que cambiaron los datos. */
export function actualizado() {
  return estado.meta?.actualizado ?? null;
}

/** Enlace a un repo por el nombre corto que usan los commits. */
export function urlRepo(nombre) {
  const repo = estado.repos.find((r) => r.nombre === nombre);
  if (repo) return repo.url;
  const usuario = estado.meta?.usuario ?? 'luciamelerof';
  return `https://github.com/${nombre.includes('/') ? nombre : `${usuario}/${nombre}`}`;
}

/** Total de commits de un mes (mes 0-11). */
export function commitsEnMes(anio, mes) {
  const prefijo = `${anio}-${String(mes + 1).padStart(2, '0')}`;
  let total = 0;
  for (const [dia, commits] of estado.dias) {
    if (dia.startsWith(prefijo)) total += commits.length;
  }
  return total;
}

/**
 * Rachas de días seguidos con al menos un commit.
 * La actual sigue viva si el último commit fue hoy o ayer
 * (hoy aún puedes hacer commit sin romperla).
 */
export function rachas(hoy) {
  const conCommits = [...estado.dias.keys()]
    .filter((dia) => estado.dias.get(dia).length > 0)
    .sort();

  let maxima = 0;
  let seguidos = 0;
  let anterior = null;
  for (const dia of conCommits) {
    seguidos = anterior && F.diasEntre(anterior, dia) === 1 ? seguidos + 1 : 1;
    maxima = Math.max(maxima, seguidos);
    anterior = dia;
  }

  const conjunto = new Set(conCommits);
  let actual = 0;
  let dia = conjunto.has(hoy) ? hoy : F.sumarDias(hoy, -1);
  while (conjunto.has(dia)) {
    actual++;
    dia = F.sumarDias(dia, -1);
  }

  return { actual, maxima, hoyConCommits: conjunto.has(hoy) };
}
