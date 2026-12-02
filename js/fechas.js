// fechas.js — Utilidades de fechas.
// Los días se manejan como texto 'AAAA-MM-DD' (formato ISO). Así se comparan
// con === y se guardan tal cual en JSON. Por dentro se usa Date en UTC para que
// el cambio de hora (verano/invierno) no desplace ningún día.

export const ZONA = 'Europe/Madrid';

export const DIAS_CORTOS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
export const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

// 'en-CA' formatea como AAAA-MM-DD
const fmtHoy = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Las fechas internas están a medianoche UTC, así que se formatean en UTC
const fmtMes = new Intl.DateTimeFormat('es-ES', { month: 'long', timeZone: 'UTC' });
const fmtMesCorto = new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'UTC' });
const fmtLargo = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** Día de hoy en Madrid, como 'AAAA-MM-DD'. */
export function hoyISO() {
  return fmtHoy.format(new Date());
}

/** 'AAAA-MM-DD' → Date a medianoche UTC. */
export function aFecha(iso) {
  const [anio, mes, dia] = iso.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia));
}

/** Date → 'AAAA-MM-DD'. */
export function aISO(fecha) {
  return fecha.toISOString().slice(0, 10);
}

/** Crea un ISO a partir de año, mes (0-11) y día. Acepta desbordes: mes 12 = enero siguiente. */
export function crearISO(anio, mes, dia) {
  return aISO(new Date(Date.UTC(anio, mes, dia)));
}

/** 'AAAA-MM-DD' → { anio, mes (0-11), dia }. */
export function partes(iso) {
  const [anio, mes, dia] = iso.split('-').map(Number);
  return { anio, mes: mes - 1, dia };
}

export function diasEnMes(anio, mes) {
  // El día 0 del mes siguiente es el último día de este mes
  return new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
}

export function sumarDias(iso, n) {
  const fecha = aFecha(iso);
  fecha.setUTCDate(fecha.getUTCDate() + n);
  return aISO(fecha);
}

/** Suma meses sin saltarse ninguno: 31 ene + 1 mes = 28/29 feb. */
export function sumarMeses(iso, n) {
  const { anio, mes, dia } = partes(iso);
  const ultimo = diasEnMes(anio, mes + n);
  return crearISO(anio, mes + n, Math.min(dia, ultimo));
}

/** Día de la semana empezando en lunes: 0 = lunes ... 6 = domingo. */
export function diaSemana(iso) {
  return (aFecha(iso).getUTCDay() + 6) % 7;
}

/** Lunes de la semana de esa fecha. */
export function inicioSemana(iso) {
  return sumarDias(iso, -diaSemana(iso));
}

/** Días que van de una fecha a otra (negativo si 'hasta' es anterior). */
export function diasEntre(desde, hasta) {
  return Math.round((aFecha(hasta) - aFecha(desde)) / 86_400_000);
}

/** Número de semana ISO 8601 (la que usan los calendarios europeos). */
export function semanaISO(iso) {
  // La semana pertenece al año en el que cae su jueves
  const jueves = sumarDias(iso, 3 - diaSemana(iso));
  const primeroDeEnero = crearISO(partes(jueves).anio, 0, 1);
  return Math.floor(diasEntre(primeroDeEnero, jueves) / 7) + 1;
}

/**
 * Semanas que se ven en la vista de mes: arrays de 7 días, de lunes a domingo,
 * incluyendo los días del mes anterior y siguiente que completan las filas.
 */
export function semanasDelMes(anio, mes) {
  const primero = crearISO(anio, mes, 1);
  const ultimo = crearISO(anio, mes, diasEnMes(anio, mes));
  const fin = sumarDias(inicioSemana(ultimo), 6);

  const semanas = [];
  let dia = inicioSemana(primero);
  while (dia <= fin) { // los ISO se comparan bien como texto
    const semana = [];
    for (let i = 0; i < 7; i++) {
      semana.push(dia);
      dia = sumarDias(dia, 1);
    }
    semanas.push(semana);
  }
  return semanas;
}

// --- Formatos de texto ---

const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** 'Diciembre' */
export function nombreMes(anio, mes) {
  return mayuscula(fmtMes.format(new Date(Date.UTC(anio, mes, 1))));
}

/** 'dic' */
export function mesCorto(iso) {
  return fmtMesCorto.format(aFecha(iso)).replace('.', '');
}

/** 'miércoles, 2 de diciembre de 2026' */
export function formatoLargo(iso) {
  return fmtLargo.format(aFecha(iso));
}
