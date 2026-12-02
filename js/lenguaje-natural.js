// lenguaje-natural.js — Convierte una frase en una entrada.
//   "examen BD viernes 10:00"    → examen · "Examen BD" · próximo viernes · 10:00
//   "entrega proyecto 15/12"     → entrega · "Entrega proyecto" · 15 de diciembre
//   "tarea repasar temas mañana" → tarea · "Repasar temas" · mañana
//
// Funciona así: busca en la frase trozos que sean fechas, horas o tipos,
// los usa y los quita; lo que queda es el título.

import * as F from './fechas.js';

const DIAS_SEMANA = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

const MESES = {
  ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5,
  jul: 6, ago: 7, sep: 8, set: 8, oct: 9, nov: 10, dic: 11,
};

// Palabra clave → tipo. "quitar" indica si la palabra sale del título
const PALABRAS_TIPO = [
  { re: /\b(examen|examenes|parcial|recuperacion|control)\b/, tipo: 'examen', quitar: false },
  { re: /\b(entrega|entregar|deadline)\b/, tipo: 'entrega', quitar: false },
  { re: /^(nota|apunte)\b/, tipo: 'nota', quitar: true },
  { re: /^(tarea|recordar|hacer)\b/, tipo: 'tarea', quitar: true },
];

// Palabras de relleno que sobran al principio o al final del título
const RELLENO = /^(?:el|la|los|las|para|de|del|a|en|y|que|este|esta)$/;

/**
 * Quita tildes y pasa a minúsculas SIN cambiar la longitud del texto,
 * para que las posiciones encontradas en la versión normalizada sirvan
 * también para recortar el texto original.
 */
function normalizar(texto) {
  let resultado = '';
  for (const caracter of texto) {
    resultado += caracter.length === 1 ? caracter.normalize('NFD')[0].toLowerCase() : caracter;
  }
  return resultado;
}

/** ISO válido o null (rechaza fechas imposibles como 31/02). */
function fechaValida(anio, mes, dia) {
  const iso = F.crearISO(anio, mes, dia);
  const p = F.partes(iso);
  return p.anio === anio && p.mes === mes && p.dia === dia ? iso : null;
}

/** Si una fecha sin año ya ha pasado, se entiende que es la del año que viene. */
function fechaFutura(mes, dia, hoy) {
  const { anio } = F.partes(hoy);
  const iso = fechaValida(anio, mes, dia);
  if (iso && iso < hoy) return fechaValida(anio + 1, mes, dia);
  return iso;
}

// -----------------------------------------------------------------------------
// Reglas de fecha: cada una devuelve un ISO a partir de la coincidencia
// -----------------------------------------------------------------------------

const REGLAS_FECHA = [
  {
    // 15/12, 15-12, 15/12/2026, 15/12/26
    re: /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?\b/,
    fecha: (m, hoy) => {
      const dia = Number(m[1]);
      const mes = Number(m[2]) - 1;
      if (!m[3]) return fechaFutura(mes, dia, hoy);
      const anio = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      return fechaValida(anio, mes, dia);
    },
  },
  {
    // 15 de diciembre, 15 dic, 15 de diciembre de 2027
    re: /\b(\d{1,2})\s+(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\b(?:\s+(?:de\s+)?(\d{4}))?/,
    fecha: (m, hoy) => {
      const dia = Number(m[1]);
      const mes = MESES[m[2]];
      return m[3] ? fechaValida(Number(m[3]), mes, dia) : fechaFutura(mes, dia, hoy);
    },
  },
  { re: /\bpasado\s+manana\b/, fecha: (m, hoy) => F.sumarDias(hoy, 2) },
  { re: /\bmanana\b/, fecha: (m, hoy) => F.sumarDias(hoy, 1) },
  { re: /\bhoy\b/, fecha: (m, hoy) => hoy },
  {
    // en 3 días, dentro de 2 semanas
    re: /\b(?:en|dentro\s+de)\s+(\d{1,3})\s+(dia|dias|semana|semanas)\b/,
    fecha: (m, hoy) => F.sumarDias(hoy, Number(m[1]) * (m[2].startsWith('semana') ? 7 : 1)),
  },
  {
    // viernes, el próximo lunes, el martes que viene
    re: /\b(?:el\s+)?(proximo\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(\s+que\s+viene)?\b/,
    fecha: (m, hoy) => {
      const objetivo = DIAS_SEMANA.indexOf(m[2]);
      let dias = (objetivo - F.diaSemana(hoy) + 7) % 7;
      // "viernes" siendo viernes = hoy; "el próximo viernes" = dentro de 7 días
      if (dias === 0 && (m[1] || m[3])) dias = 7;
      return F.sumarDias(hoy, dias);
    },
  },
];

// Horas: 10:00, 9:30, 10h, 10h30, a las 10, a las 10:30
const REGLA_HORA = /\b(?:a\s+las\s+)?([01]?\d|2[0-3])(?::([0-5]\d)|h([0-5]\d)?)(?![\d/])|\ba\s+las\s+([01]?\d|2[0-3])\b/;

// -----------------------------------------------------------------------------
// Función principal
// -----------------------------------------------------------------------------

/**
 * @param {string} texto  lo que se ha escrito
 * @param {string} hoy    'AAAA-MM-DD'
 * @param {string} fechaPorDefecto  si la frase no dice día
 * @returns {{ tipo, titulo, fecha, hora, fechaDetectada: boolean }}
 */
export function interpretar(texto, hoy, fechaPorDefecto = hoy) {
  let original = texto.trim().replace(/\s+/g, ' ');
  let norm = normalizar(original);

  /** Quita del texto el trozo [inicio, fin) en las dos versiones a la vez. */
  const recortar = (inicio, fin) => {
    original = `${original.slice(0, inicio)} ${original.slice(fin)}`;
    norm = `${norm.slice(0, inicio)} ${norm.slice(fin)}`;
  };

  // 1. Hora
  let hora = null;
  const mHora = REGLA_HORA.exec(norm);
  if (mHora) {
    const h = mHora[1] ?? mHora[4];
    const min = mHora[2] ?? mHora[3] ?? '00';
    hora = `${h.padStart(2, '0')}:${min}`;
    recortar(mHora.index, mHora.index + mHora[0].length);
  }

  // 2. Fecha (la primera regla que encaje y dé una fecha válida)
  let fecha = null;
  for (const regla of REGLAS_FECHA) {
    const m = regla.re.exec(norm);
    if (!m) continue;
    const resultado = regla.fecha(m, hoy);
    if (resultado) {
      fecha = resultado;
      recortar(m.index, m.index + m[0].length);
      break;
    }
  }

  // 3. Tipo
  let tipo = 'tarea';
  original = original.trim();
  norm = norm.trim();
  for (const { re, tipo: t, quitar } of PALABRAS_TIPO) {
    const m = re.exec(norm);
    if (!m) continue;
    tipo = t;
    if (quitar) {
      original = original.slice(m[0].length);
      norm = norm.slice(m[0].length);
    }
    break;
  }

  // 4. Título: lo que queda, sin palabras de relleno en los extremos
  const palabras = original.split(' ').filter(Boolean);
  while (palabras.length && RELLENO.test(normalizar(palabras.at(-1)))) palabras.pop();
  while (palabras.length && RELLENO.test(normalizar(palabras[0]))) palabras.shift();
  let titulo = palabras.join(' ');
  titulo = titulo.charAt(0).toUpperCase() + titulo.slice(1);

  return {
    tipo,
    titulo,
    fecha: fecha ?? fechaPorDefecto,
    hora,
    fechaDetectada: fecha !== null,
  };
}
