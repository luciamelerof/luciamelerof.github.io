// vista-github.js — Cómo se pintan los datos de GitHub: heatmap en el
// calendario, commits del día, rachas y tarjetas de repositorios.

import * as G from './github.js';
import * as F from './fechas.js';
import { crear, icono } from './ui.js';

const REPOS_VISIBLES = 6; // el resto queda detrás de "Ver todos"

const tiempoRelativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

/** 'hace 3 horas', 'ayer', 'hace 2 semanas'... */
export function haceCuanto(fechaISO) {
  const segundos = (new Date(fechaISO) - Date.now()) / 1000;
  const unidades = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['week', 604_800],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  for (const [unidad, tamano] of unidades) {
    if (Math.abs(segundos) >= tamano) return tiempoRelativo.format(Math.round(segundos / tamano), unidad);
  }
  return 'ahora mismo';
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// -----------------------------------------------------------------------------
// Calendario
// -----------------------------------------------------------------------------

/**
 * Añade el heatmap y el número de commits a un día del calendario.
 * @param {string} iso
 * @param {HTMLElement} boton  botón del día (celda del mes o cabecera de la semana)
 * @param {{ fueraDeMes?: boolean }} opciones
 */
export function decorarDia(iso, boton, { fueraDeMes = false } = {}) {
  const total = G.commitsDelDia(iso).length;
  if (total === 0) return;

  // Los días de otros meses no se colorean: pertenecen a su propio mes
  if (!fueraDeMes) boton.dataset.heat = String(G.nivelHeat(total));

  const contador = crear('span', 'contador-commits mono', String(total));
  contador.setAttribute('aria-hidden', 'true'); // ya va en la etiqueta del botón
  boton.append(contador);
}

/** Texto extra para la etiqueta accesible del día: ', 3 commits'. */
export function describirCommits(iso) {
  const total = G.commitsDelDia(iso).length;
  return total ? `, ${plural(total, 'commit', 'commits')}` : '';
}

/** Pie del calendario: leyenda del heatmap y cuándo se actualizaron los datos. */
export function pintarPieCalendario(contenedor) {
  if (G.fase() !== 'ok') {
    contenedor.replaceChildren(
      crear('p', 'cal-pie__estado mono', G.fase() === 'cargando' ? 'Cargando commits…' : 'Sin datos de commits todavía.'),
    );
    return;
  }

  const leyenda = crear('div', 'leyenda-heat');
  leyenda.setAttribute('aria-hidden', 'true');
  leyenda.append(crear('span', '', 'menos'));
  for (let nivel = 0; nivel <= 4; nivel++) {
    const caja = crear('span', 'leyenda-heat__caja');
    caja.style.background = `var(--heat-${nivel})`;
    leyenda.append(caja);
  }
  leyenda.append(crear('span', '', 'más'));

  const fecha = G.actualizado();
  const estado = crear('p', 'cal-pie__estado mono', `Commits actualizados ${haceCuanto(fecha)}`);
  estado.title = new Date(fecha).toLocaleString('es-ES');

  contenedor.replaceChildren(leyenda, estado);
}

// -----------------------------------------------------------------------------
// Panel del día
// -----------------------------------------------------------------------------

/** Commits del día agrupados por repositorio. */
export function pintarCommitsDelDia(iso, contenedor) {
  if (G.fase() === 'cargando') {
    contenedor.replaceChildren(crear('p', 'vacio', 'Cargando commits…'));
    return;
  }
  if (G.fase() === 'sin-datos') {
    contenedor.replaceChildren(crear('p', 'vacio', 'Sin datos de commits todavía.'));
    return;
  }

  const commits = G.commitsDelDia(iso);
  if (commits.length === 0) {
    contenedor.replaceChildren(crear('p', 'vacio', 'Sin commits este día.'));
    return;
  }

  // Agrupar por repo manteniendo el orden por hora
  const porRepo = new Map();
  for (const commit of commits) {
    if (!porRepo.has(commit.repo)) porRepo.set(commit.repo, []);
    porRepo.get(commit.repo).push(commit);
  }

  const nodos = [];
  for (const [repo, lista] of porRepo) {
    const grupo = crear('section', 'commits-repo');

    const cabecera = crear('h4', 'commits-repo__nombre');
    const enlace = crear('a', '', repo);
    enlace.href = G.urlRepo(repo);
    enlace.target = '_blank';
    enlace.rel = 'noopener noreferrer';
    cabecera.append(icono('folder-git-2'), enlace, crear('span', 'commits-repo__total mono', String(lista.length)));
    grupo.append(cabecera);

    const ul = crear('ul', 'commits-lista');
    ul.setAttribute('role', 'list');
    for (const commit of lista) {
      const li = crear('li', 'commit');
      const sha = crear('a', 'commit__sha mono', commit.sha);
      sha.href = commit.url;
      sha.target = '_blank';
      sha.rel = 'noopener noreferrer';
      sha.setAttribute('aria-label', `Commit ${commit.sha} en GitHub`);
      li.append(
        sha,
        crear('span', 'commit__mensaje', commit.mensaje),
        crear('span', 'commit__hora mono', commit.hora),
      );
      ul.append(li);
    }
    grupo.append(ul);
    nodos.push(grupo);
  }
  contenedor.replaceChildren(...nodos);
}

// -----------------------------------------------------------------------------
// Columna lateral: racha
// -----------------------------------------------------------------------------

export function pintarRacha(contenedor) {
  if (G.fase() !== 'ok') {
    contenedor.replaceChildren(crear('p', 'vacio', G.fase() === 'cargando' ? 'Cargando…' : 'Sin datos de commits todavía.'));
    return;
  }

  const hoy = F.hoyISO();
  const { actual, maxima, hoyConCommits } = G.rachas(hoy);
  const { anio, mes } = F.partes(hoy);

  const dl = crear('dl', 'cifras');
  const fila = (etiqueta, valor, unidad) => {
    const div = crear('div', 'cifras__fila');
    const dd = crear('dd', '');
    dd.append(crear('span', 'cifra', String(valor).padStart(2, '0')), crear('span', 'cifras__unidad', unidad));
    div.append(crear('dt', '', etiqueta), dd);
    dl.append(div);
  };
  fila('actual', actual, actual === 1 ? 'día' : 'días');
  fila('máxima', maxima, maxima === 1 ? 'día' : 'días');
  fila(`${F.nombreMes(anio, mes).toLowerCase()}`, G.commitsEnMes(anio, mes), 'commits');

  const nodos = [dl];
  // Aviso amable si la racha depende de lo que hagas hoy
  if (actual > 0 && !hoyConCommits) {
    nodos.push(crear('p', 'cifras__nota', 'Haz un commit hoy para no romper la racha.'));
  }
  contenedor.replaceChildren(...nodos);
}

// -----------------------------------------------------------------------------
// Repositorios
// -----------------------------------------------------------------------------

let mostrarTodos = false;

export function pintarRepos(contenedor) {
  if (G.fase() === 'cargando') {
    contenedor.replaceChildren(crear('p', 'vacio', 'Cargando repositorios…'));
    return;
  }
  const lista = G.repos();
  if (lista.length === 0) {
    contenedor.replaceChildren(crear('p', 'vacio', 'Los repositorios aparecerán cuando el Action genere los datos.'));
    return;
  }

  const visibles = mostrarTodos ? lista : lista.slice(0, REPOS_VISIBLES);
  const rejilla = crear('ul', 'repos__rejilla');
  rejilla.setAttribute('role', 'list');
  rejilla.id = 'rejilla-repos';

  for (const repo of visibles) {
    const li = crear('li', 'tarjeta repo');

    const titulo = crear('h3', 'tarjeta__titulo');
    const enlace = crear('a', '', repo.nombre);
    enlace.href = repo.url;
    enlace.target = '_blank';
    enlace.rel = 'noopener noreferrer';
    titulo.append(enlace);
    li.append(titulo);

    if (repo.descripcion) li.append(crear('p', 'repo__descripcion', repo.descripcion));

    const meta = crear('div', 'tarjeta__meta');
    if (repo.lenguaje) {
      const lenguaje = crear('span', 'repo__lenguaje', repo.lenguaje);
      lenguaje.style.setProperty('--color-lenguaje', repo.colorLenguaje ?? 'var(--ink-2)');
      meta.append(lenguaje);
    }
    const push = crear('span', '', haceCuanto(repo.ultimoPush));
    push.title = `Último push: ${new Date(repo.ultimoPush).toLocaleString('es-ES')}`;
    meta.append(push);
    if (repo.fork) meta.append(crear('span', 'repo__marca', 'fork'));
    if (repo.archivado) meta.append(crear('span', 'repo__marca', 'archivado'));
    if (repo.estrellas > 0) {
      const estrellas = crear('span', 'repo__estrellas', String(repo.estrellas));
      estrellas.prepend(icono('star'));
      estrellas.setAttribute('aria-label', plural(repo.estrellas, 'estrella', 'estrellas'));
      meta.append(estrellas);
    }
    li.append(meta);

    rejilla.append(li);
  }

  const nodos = [rejilla];
  if (lista.length > REPOS_VISIBLES) {
    const boton = crear('button', 'btn btn--fantasma repos__mas', mostrarTodos ? 'Ver menos' : `Ver los ${lista.length}`);
    boton.type = 'button';
    boton.setAttribute('aria-expanded', String(mostrarTodos));
    boton.setAttribute('aria-controls', 'rejilla-repos');
    boton.dataset.foco = 'repos-mas';
    boton.addEventListener('click', () => {
      mostrarTodos = !mostrarTodos;
      pintarRepos(contenedor);
      contenedor.querySelector('.repos__mas')?.focus();
    });
    nodos.push(boton);
  }
  contenedor.replaceChildren(...nodos);
}
