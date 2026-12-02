// vista-entradas.js — Cómo se pintan las entradas: marcas en las celdas del mes,
// tarjetas en la semana y en el panel del día, y la lista de "Próximos".

import * as E from './entradas.js';
import * as F from './fechas.js';
import { crear, icono, botonIcono } from './ui.js';
import { markdownAHTML } from './markdown.js';

const MAX_MARCAS = 3; // en una celda del mes caben 3; el resto se resume en "+N"

/** Clases de tipo y urgencia que comparten todos los componentes. */
function clasesEntrada(entrada, urg) {
  const clases = [`tipo--${entrada.tipo}`];
  if (urg) clases.push(`urg--${urg.nivel}`);
  if (entrada.hecha) clases.push('es-hecha');
  return clases;
}

// -----------------------------------------------------------------------------
// Vista de mes: marcas dentro de la celda
// -----------------------------------------------------------------------------

export function pintarCelda(iso, contenedor) {
  const hoy = F.hoyISO();
  const lista = E.delDia(iso);

  for (const entrada of lista.slice(0, MAX_MARCAS)) {
    const marca = crear('span', ['marca', ...clasesEntrada(entrada, E.urgencia(entrada, hoy))].join(' '));
    marca.append(icono(E.TIPOS[entrada.tipo].icono), crear('span', 'marca__texto', entrada.titulo));
    contenedor.append(marca);
  }
  if (lista.length > MAX_MARCAS) {
    contenedor.append(crear('span', 'marca-mas mono', `+${lista.length - MAX_MARCAS}`));
  }
}

/** Texto extra para la etiqueta accesible del día: ', 2 entradas'. */
export function describirDia(iso) {
  const n = E.delDia(iso).length;
  if (n === 0) return '';
  return `, ${n} ${n === 1 ? 'entrada' : 'entradas'}`;
}

// -----------------------------------------------------------------------------
// Tarjeta de entrada (semana y panel del día)
// -----------------------------------------------------------------------------

/**
 * @param {object} entrada
 * @param {object} opciones
 * @param {boolean} opciones.detalle  true en el panel: muestra la nota y el botón de borrar
 */
export function tarjetaEntrada(entrada, { detalle = false } = {}) {
  const hoy = F.hoyISO();
  const urg = E.urgencia(entrada, hoy);
  const tipo = E.TIPOS[entrada.tipo];

  const clases = ['entrada', ...clasesEntrada(entrada, urg)];
  if (!detalle) clases.push('entrada--compacta');
  const tarjeta = crear('article', clases.join(' '));
  tarjeta.dataset.id = entrada.id;

  // Casilla de "hecha" (solo tareas)
  if (entrada.tipo === 'tarea') {
    const casilla = crear('input', 'entrada__check');
    casilla.type = 'checkbox';
    casilla.checked = entrada.hecha;
    casilla.dataset.accion = 'alternar';
    casilla.dataset.foco = `check:${entrada.id}`;
    casilla.setAttribute('aria-label', `Hecha: ${entrada.titulo}`);
    tarjeta.append(casilla);
  } else {
    tarjeta.append(icono(tipo.icono));
  }

  const principal = crear('div', 'entrada__principal');

  // El título es un botón que abre la edición
  const titulo = crear('button', 'entrada__titulo', entrada.titulo);
  titulo.type = 'button';
  titulo.dataset.accion = 'editar';
  titulo.dataset.foco = `editar:${entrada.id}`;
  titulo.setAttribute('aria-label', `${tipo.nombre}: ${entrada.titulo}. Editar`);
  principal.append(titulo);

  // Línea de datos: hora, límite y urgencia
  const meta = [];
  if (entrada.hora) meta.push(entrada.hora);
  if (entrada.tipo === 'tarea' && entrada.limite) meta.push(`límite ${fechaCorta(entrada.limite)}`);
  if (urg && urg.nivel !== 'pasado') meta.push(E.textoUrgencia(urg));
  if (meta.length) principal.append(crear('p', 'entrada__meta mono', meta.join(' · ')));

  if (detalle && entrada.texto) {
    const nota = crear('div', 'entrada__texto prosa');
    nota.innerHTML = markdownAHTML(entrada.texto); // HTML seguro: markdown.js escapa todo
    principal.append(nota);
  }
  tarjeta.append(principal);

  // Insignia de urgencia cuando ya aprieta (en la semana no cabe: basta el color)
  if (detalle && urg && ['hoy', 'inminente', 'vencida'].includes(urg.nivel)) {
    const insignia = crear('span', 'insignia mono', E.textoCortoUrgencia(urg));
    insignia.setAttribute('aria-hidden', 'true'); // ya se lee en la línea de datos
    tarjeta.append(insignia);
  }

  if (detalle) {
    const borrar = botonIcono('trash-2', `Borrar ${entrada.titulo}`, 'entrada__borrar');
    borrar.dataset.accion = 'borrar';
    tarjeta.append(borrar);
  } else {
    // En la semana las tarjetas se pueden arrastrar a otro día
    tarjeta.draggable = true;
  }

  return tarjeta;
}

/** Cuerpo de un día en la vista de semana: tarjetas + botón para añadir. */
export function pintarDia(iso, cuerpo) {
  for (const entrada of E.delDia(iso)) cuerpo.append(tarjetaEntrada(entrada));

  const anadir = crear('button', 'dia__anadir');
  anadir.type = 'button';
  anadir.dataset.accion = 'nueva';
  anadir.dataset.fechaNueva = iso;
  anadir.setAttribute('aria-label', `Añadir entrada el ${F.formatoLargo(iso)}`);
  anadir.append(icono('plus'), crear('span', '', 'Añadir'));
  cuerpo.append(anadir);
}

// -----------------------------------------------------------------------------
// Próximos (columna lateral)
// -----------------------------------------------------------------------------

export function pintarProximos(contenedor) {
  const hoy = F.hoyISO();
  const lista = E.proximas(hoy);

  if (lista.length === 0) {
    contenedor.replaceChildren(crear('p', 'vacio', 'Nada pendiente por ahora.'));
    return;
  }

  const ul = crear('ul', 'proximos');
  ul.setAttribute('role', 'list');

  for (const { entrada, urgencia: urg } of lista) {
    const li = crear('li', ['proximo', ...clasesEntrada(entrada, urg)].join(' '));

    const fila = crear('div', 'proximo__fila');
    const titulo = crear('button', 'proximo__titulo');
    titulo.type = 'button';
    titulo.dataset.accion = 'abrir-dia';
    titulo.dataset.dia = E.fechaObjetivo(entrada);
    titulo.dataset.foco = `proximo:${entrada.id}`;
    titulo.append(icono(E.TIPOS[entrada.tipo].icono), crear('span', '', entrada.titulo));
    // Texto completo para lectores de pantalla
    titulo.append(crear('span', 'visually-hidden', `, ${E.TIPOS[entrada.tipo].nombre.toLowerCase()}, ${E.textoUrgencia(urg)}`));

    const dias = crear('span', 'proximo__dias mono', E.textoCortoUrgencia(urg));
    dias.setAttribute('aria-hidden', 'true');
    fila.append(titulo, dias);

    const fecha = E.fechaObjetivo(entrada);
    const detalle = crear('p', 'proximo__fecha mono',
      `${F.DIAS_CORTOS[F.diaSemana(fecha)]} ${fechaCorta(fecha)}${entrada.hora ? ` · ${entrada.hora}` : ''}`);

    // Regla de 14 días: se llena según se acerca la fecha
    const progreso = Math.min(1, Math.max(0, (E.DIAS_REGLA - urg.dias) / E.DIAS_REGLA));
    const regla = crear('div', 'regla');
    regla.setAttribute('aria-hidden', 'true');
    regla.style.setProperty('--progreso', `${progreso * 100}%`);
    regla.append(crear('span', 'regla__relleno'));

    li.append(fila, detalle, regla);
    ul.append(li);
  }
  contenedor.replaceChildren(ul);
}

/** '4 dic' */
function fechaCorta(iso) {
  return `${F.partes(iso).dia} ${F.mesCorto(iso)}`;
}
