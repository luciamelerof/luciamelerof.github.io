// ics.js — Formato iCalendar (.ics), el que entienden Google Calendar, Outlook y Moodle.
//   · exportarICS: tus exámenes y entregas → archivo .ics para Google Calendar
//   · leerEventosICS: archivo .ics (por ejemplo, el de Moodle) → lista de eventos

import { ZONA } from './fechas.js';

// -----------------------------------------------------------------------------
// Exportar
// -----------------------------------------------------------------------------

/** Escapa el texto según la norma iCalendar (RFC 5545). */
function escaparTexto(texto) {
  return texto
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Las líneas .ics no deben pasar de 75 bytes: se parten con salto + espacio. */
function plegar(linea) {
  const bytes = new TextEncoder().encode(linea);
  if (bytes.length <= 75) return linea;
  const trozos = [];
  let actual = '';
  for (const caracter of linea) {
    const limite = trozos.length === 0 ? 75 : 74; // las siguientes empiezan con un espacio
    if (new TextEncoder().encode(actual + caracter).length > limite) {
      trozos.push(actual);
      actual = '';
    }
    actual += caracter;
  }
  trozos.push(actual);
  return trozos.join('\r\n ');
}

/** Desfase de Madrid en minutos para una fecha concreta (60 en invierno, 120 en verano). */
function desfaseMadrid(fecha) {
  const texto = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, timeZoneName: 'longOffset' })
    .formatToParts(fecha)
    .find((p) => p.type === 'timeZoneName').value; // 'GMT+01:00'
  const m = texto.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

/** '2026-12-04' + '10:00' (hora de Madrid) → '20261204T090000Z' (UTC). */
function aUTC(iso, hora) {
  const [anio, mes, dia] = iso.split('-').map(Number);
  const [h, min] = hora.split(':').map(Number);
  const comoSiFueraUTC = new Date(Date.UTC(anio, mes - 1, dia, h, min));
  const real = new Date(comoSiFueraUTC - desfaseMadrid(comoSiFueraUTC) * 60_000);
  return real.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
}

const sinGuiones = (iso) => iso.replace(/-/g, '');

/** '20261204T090000Z' → '20261204T100000Z' */
function unaHoraDespues(utc) {
  const m = utc.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  const fecha = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] + 1, +m[5], +m[6]));
  return fecha.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
}

/**
 * Genera el texto .ics de las entradas.
 * Con hora: evento de 1 hora. Sin hora: evento de día completo.
 */
export function generarICS(entradas) {
  const ahora = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//luciamelerof//agenda//ES',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Agenda · exámenes y entregas',
  ];

  for (const e of entradas) {
    lineas.push('BEGIN:VEVENT', `UID:${e.id}@luciamelerof.github.io`, `DTSTAMP:${ahora}`);
    if (e.hora) {
      const inicio = aUTC(e.fecha, e.hora);
      lineas.push(`DTSTART:${inicio}`, `DTEND:${unaHoraDespues(inicio)}`);
    } else {
      // En día completo, DTEND es el día siguiente (no incluido)
      const siguiente = new Date(`${e.fecha}T00:00:00Z`);
      siguiente.setUTCDate(siguiente.getUTCDate() + 1);
      lineas.push(
        `DTSTART;VALUE=DATE:${sinGuiones(e.fecha)}`,
        `DTEND;VALUE=DATE:${sinGuiones(siguiente.toISOString().slice(0, 10))}`,
      );
    }
    const prefijo = e.tipo === 'examen' ? 'Examen' : 'Entrega';
    const titulo = e.titulo.toLowerCase().startsWith(prefijo.toLowerCase()) ? e.titulo : `${prefijo}: ${e.titulo}`;
    lineas.push(`SUMMARY:${escaparTexto(titulo)}`);
    if (e.texto) lineas.push(`DESCRIPTION:${escaparTexto(e.texto)}`);
    lineas.push('END:VEVENT');
  }

  lineas.push('END:VCALENDAR');
  return lineas.map(plegar).join('\r\n') + '\r\n';
}

/** Descarga el .ics. */
export function descargarICS(entradas, nombreArchivo) {
  const blob = new Blob([generarICS(entradas)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// -----------------------------------------------------------------------------
// Importar
// -----------------------------------------------------------------------------

function desescapar(texto) {
  return texto
    .replace(/\\n/gi, '\n')
    .replace(/\\([,;\\])/g, '$1');
}

const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtHora = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/**
 * Convierte un DTSTART en { fecha, hora } en hora de Madrid.
 *   20261204            → día completo
 *   20261204T225900Z    → UTC, se pasa a Madrid
 *   20261204T225900     → hora local (se asume Madrid)
 */
function interpretarFecha(valor) {
  const m = valor.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, a, mes, d, h, min, , z] = m;
  if (!h) return { fecha: `${a}-${mes}-${d}`, hora: null };
  if (!z) return { fecha: `${a}-${mes}-${d}`, hora: `${h}:${min}` };
  const instante = new Date(Date.UTC(+a, +mes - 1, +d, +h, +min));
  return { fecha: fmtDia.format(instante), hora: fmtHora.format(instante) };
}

/**
 * Lee el texto de un .ics y devuelve sus eventos:
 * [{ uid, titulo, fecha, hora, descripcion, categorias }]
 */
export function leerEventosICS(texto) {
  // Las líneas largas vienen partidas: una línea que empieza por espacio continúa la anterior
  const lineas = texto.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const eventos = [];
  let actual = null;

  for (const linea of lineas) {
    if (linea === 'BEGIN:VEVENT') {
      actual = {};
    } else if (linea === 'END:VEVENT') {
      if (actual) eventos.push(actual);
      actual = null;
    } else if (actual) {
      const dosPuntos = linea.indexOf(':');
      if (dosPuntos === -1) continue;
      const nombre = linea.slice(0, dosPuntos).split(';')[0].toUpperCase(); // sin parámetros (;TZID=...)
      const valor = linea.slice(dosPuntos + 1);
      actual[nombre] = valor;
    }
  }

  return eventos
    .map((e) => {
      const inicio = e.DTSTART && interpretarFecha(e.DTSTART.trim());
      if (!inicio || !e.SUMMARY) return null;
      return {
        uid: e.UID ?? `${e.SUMMARY}-${e.DTSTART}`,
        // Moodle añade coletillas como "vence" o "se cierra": sobran en el título
        titulo: desescapar(e.SUMMARY).replace(/\s+(vence|se cierra|se abre|is due|closes|opens)$/i, '').trim(),
        fecha: inicio.fecha,
        hora: inicio.hora,
        descripcion: e.DESCRIPTION ? desescapar(e.DESCRIPTION).trim() : '',
        categorias: e.CATEGORIES ? desescapar(e.CATEGORIES) : '',
      };
    })
    .filter(Boolean);
}

/**
 * Decide el tipo de un evento de Moodle por sus palabras:
 * cuestionarios y exámenes → examen; lo demás (tareas que vencen) → entrega.
 */
export function tipoEventoMoodle(evento) {
  const texto = `${evento.titulo} ${evento.categorias}`.toLowerCase();
  if (/(examen|cuestionario|quiz|prueba|test\b)/.test(texto)) return 'examen';
  return 'entrega';
}
