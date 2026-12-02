// entradas.js — Datos de las entradas (tareas, notas, entregas y exámenes):
// crear, editar, borrar, consultar y calcular su urgencia.
// No toca el DOM: cuando algo cambia, avisa a quien se haya suscrito.

import { cargarEntradas, guardarEntradas, alCambiarEnOtraPestana } from './almacenamiento.js';
import { diasEntre } from './fechas.js';

export const TIPOS = {
  tarea: { nombre: 'Tarea', icono: 'square-check' },
  nota: { nombre: 'Nota', icono: 'notebook-pen' },
  entrega: { nombre: 'Entrega', icono: 'package' },
  examen: { nombre: 'Examen', icono: 'graduation-cap' },
};

// Orden dentro de un mismo día: lo más importante arriba
const ORDEN_TIPO = { examen: 0, entrega: 1, tarea: 2, nota: 3 };

// Días que abarca la regla del panel "Próximos"
export const DIAS_REGLA = 14;

let entradas = cargarEntradas();
const suscriptores = new Set();

/** Registra una función que se llama cada vez que cambian las entradas. */
export function suscribir(funcion) {
  suscriptores.add(funcion);
}

function guardarYAvisar() {
  try {
    guardarEntradas(entradas);
  } catch (error) {
    // Normalmente: almacenamiento lleno o modo privado
    console.error(error);
    suscriptores.forEach((f) => f({ error: 'No se han podido guardar los cambios en este navegador.' }));
    return;
  }
  suscriptores.forEach((f) => f({}));
}

// Si se edita en otra pestaña, esta se actualiza sola
alCambiarEnOtraPestana((nuevas) => {
  entradas = nuevas;
  suscriptores.forEach((f) => f({}));
});

// -----------------------------------------------------------------------------
// Consultas
// -----------------------------------------------------------------------------

export function todas() {
  return [...entradas];
}

export function buscarPorId(id) {
  return entradas.find((e) => e.id === id);
}

/** Entradas de un día, ordenadas por hora y luego por tipo. */
export function delDia(iso) {
  return entradas
    .filter((e) => e.fecha === iso)
    .sort(compararEntradas);
}

function compararEntradas(a, b) {
  // Las que tienen hora van primero, en orden; luego por tipo
  if (a.hora && b.hora && a.hora !== b.hora) return a.hora < b.hora ? -1 : 1;
  if (a.hora && !b.hora) return -1;
  if (!a.hora && b.hora) return 1;
  return ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo];
}

/**
 * Lo que hay que tener en el radar: tareas vencidas y todo lo que tiene
 * fecha objetivo dentro de los próximos `horizonte` días.
 */
export function proximas(hoy, horizonte = 30) {
  return entradas
    .map((entrada) => ({ entrada, urgencia: urgencia(entrada, hoy) }))
    .filter(({ urgencia: u }) => u && u.nivel !== 'pasado' && u.dias <= horizonte)
    .sort((a, b) => a.urgencia.dias - b.urgencia.dias || compararEntradas(a.entrada, b.entrada));
}

/** Quita tildes y mayúsculas para comparar textos. */
function sinTildes(texto) {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Busca en el título y las notas. Todas las palabras deben aparecer.
 * Primero lo que está por venir (más cercano antes), luego lo pasado.
 */
export function buscar(consulta, hoy, limite = 8) {
  const palabras = sinTildes(consulta).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];

  return entradas
    .filter((e) => {
      const texto = sinTildes(`${e.titulo} ${e.texto}`);
      return palabras.every((p) => texto.includes(p));
    })
    .sort((a, b) => {
      const futuroA = a.fecha >= hoy;
      const futuroB = b.fecha >= hoy;
      if (futuroA !== futuroB) return futuroA ? -1 : 1;
      return futuroA ? a.fecha.localeCompare(b.fecha) : b.fecha.localeCompare(a.fecha);
    })
    .slice(0, limite);
}

// -----------------------------------------------------------------------------
// Urgencia
// -----------------------------------------------------------------------------

/** Fecha que marca el plazo: el día del examen o entrega, o el límite de una tarea. */
export function fechaObjetivo(entrada) {
  if (entrada.tipo === 'examen' || entrada.tipo === 'entrega') return entrada.fecha;
  if (entrada.tipo === 'tarea') return entrada.limite;
  return null;
}

/**
 * Nivel de urgencia de una entrada respecto a hoy.
 * Devuelve null si no tiene plazo (notas, tareas sin límite o ya hechas).
 *   lejos (> 7 días) · cerca (3-7) · inminente (1-2) · hoy · vencida (tarea pasada) · pasado (examen pasado)
 */
export function urgencia(entrada, hoy) {
  const objetivo = fechaObjetivo(entrada);
  if (!objetivo) return null;
  if (entrada.tipo === 'tarea' && entrada.hecha) return null;

  const dias = diasEntre(hoy, objetivo);
  let nivel;
  if (dias < 0) nivel = entrada.tipo === 'tarea' ? 'vencida' : 'pasado';
  else if (dias === 0) nivel = 'hoy';
  else if (dias <= 2) nivel = 'inminente';
  else if (dias <= 7) nivel = 'cerca';
  else nivel = 'lejos';

  return { nivel, dias };
}

/** Texto para leer en voz alta o mostrar: 'faltan 3 días', 'vencida hace 1 día'... */
export function textoUrgencia({ nivel, dias }) {
  const plural = (n) => (n === 1 ? 'día' : 'días');
  if (nivel === 'hoy') return 'es hoy';
  if (nivel === 'vencida') return `vencida hace ${-dias} ${plural(-dias)}`;
  if (nivel === 'pasado') return `fue hace ${-dias} ${plural(-dias)}`;
  return `${dias === 1 ? 'falta' : 'faltan'} ${dias} ${plural(dias)}`;
}

/** Texto corto para la insignia: 'HOY', '2 d', 'vencida'. */
export function textoCortoUrgencia({ nivel, dias }) {
  if (nivel === 'hoy') return 'HOY';
  if (nivel === 'vencida') return 'vencida';
  if (nivel === 'pasado') return 'pasado';
  return `${dias} d`;
}

// -----------------------------------------------------------------------------
// Cambios
// -----------------------------------------------------------------------------

export function crear(datos) {
  const ahora = new Date().toISOString();
  const entrada = normalizar({ ...datos, id: generarId(), creada: ahora, actualizada: ahora });
  entradas.push(entrada);
  guardarYAvisar();
  return entrada;
}

export function actualizar(id, cambios) {
  const indice = entradas.findIndex((e) => e.id === id);
  if (indice === -1) return;
  entradas[indice] = normalizar({
    ...entradas[indice],
    ...cambios,
    actualizada: new Date().toISOString(),
  });
  guardarYAvisar();
}

export function alternarHecha(id) {
  const entrada = buscarPorId(id);
  if (entrada) actualizar(id, { hecha: !entrada.hecha });
}

/** Borra y devuelve la entrada borrada (para poder deshacer). */
export function borrar(id) {
  const entrada = buscarPorId(id);
  entradas = entradas.filter((e) => e.id !== id);
  guardarYAvisar();
  return entrada;
}

/** Vuelve a meter una entrada borrada, con su mismo id. */
export function restaurar(entrada) {
  if (!buscarPorId(entrada.id)) entradas.push(entrada);
  guardarYAvisar();
}

/**
 * Importa eventos de otro calendario (Moodle). Si un evento ya se importó
 * antes (mismo uid), se actualizan su título, día y hora, pero se respetan
 * tus notas. Devuelve cuántas entradas son nuevas y cuántas se actualizaron.
 * @param {Array<{uid, titulo, fecha, hora, descripcion, tipo}>} eventos
 * @param {string} origen  p. ej. 'moodle'
 */
export function importarExternas(eventos, origen) {
  let nuevas = 0;
  let actualizadas = 0;
  const ahora = new Date().toISOString();

  for (const ev of eventos) {
    const existente = entradas.find((e) => e.origen === origen && e.uidExterno === ev.uid);
    if (existente) {
      const cambia = existente.titulo !== ev.titulo || existente.fecha !== ev.fecha || existente.hora !== ev.hora;
      if (cambia) {
        Object.assign(existente, { titulo: ev.titulo, fecha: ev.fecha, hora: ev.hora, actualizada: ahora });
        actualizadas++;
      }
    } else {
      entradas.push(normalizar({
        id: generarId(),
        tipo: ev.tipo,
        titulo: ev.titulo.slice(0, 200),
        fecha: ev.fecha,
        hora: ev.hora,
        texto: ev.descripcion,
        origen,
        uidExterno: ev.uid,
        creada: ahora,
        actualizada: ahora,
      }));
      nuevas++;
    }
  }

  if (nuevas || actualizadas) guardarYAvisar();
  return { nuevas, actualizadas };
}

/** Sustituye todo (al importar una copia de seguridad). */
export function reemplazarTodas(nuevas) {
  entradas = [...nuevas];
  guardarYAvisar();
}

/**
 * Id único para cada entrada. crypto.randomUUID() solo existe en "contextos
 * seguros" (https o localhost); algunas vistas previas, como la que va dentro
 * de VS Code, no lo son. En ese caso se genera uno equivalente a mano.
 */
function generarId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Limpia los campos según el tipo, para no guardar datos que no aplican. */
function normalizar(e) {
  return {
    id: e.id,
    tipo: e.tipo,
    titulo: e.titulo.trim(),
    fecha: e.fecha,
    hora: e.hora || null,
    limite: e.tipo === 'tarea' ? e.limite || null : null,
    texto: e.texto ?? '',
    hecha: e.tipo === 'tarea' ? Boolean(e.hecha) : false,
    origen: e.origen ?? null,
    uidExterno: e.uidExterno ?? null,
    creada: e.creada,
    actualizada: e.actualizada,
  };
}
