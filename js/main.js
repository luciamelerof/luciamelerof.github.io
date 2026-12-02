// main.js — Punto de entrada: crea los módulos y los conecta entre sí.

import * as E from './entradas.js';
import * as F from './fechas.js';
import { exportarJSON, leerCopiaJSON } from './almacenamiento.js';
import { crearCalendario } from './calendario.js';
import { crearPanelDia } from './panel-dia.js';
import { crearFormulario } from './formulario.js';
import { pintarCelda, pintarDia, describirDia, pintarProximos } from './vista-entradas.js';
import { cargarDatosGitHub } from './github.js';
import {
  decorarDia, describirCommits, pintarCommitsDelDia,
  pintarPieCalendario, pintarRacha, pintarRepos,
} from './vista-github.js';
import { cargarFestivos, decorarFestivo, pintarFestivo, describirFestivo } from './festivos.js';
import { crearPaleta } from './paleta.js';
import { iniciarAtajos } from './atajos.js';
import { descargarICS, leerEventosICS, tipoEventoMoodle } from './ics.js';
import { iniciarTema, aviso, conservarFoco } from './ui.js';

iniciarTema(document.querySelector('#boton-tema'));

const zonaProximos = document.querySelector('[data-proximos]');
const zonaRacha = document.querySelector('[data-racha]');
const zonaRepos = document.querySelector('[data-repos]');
const piePagina = document.querySelector('[data-cal-pie]');
const dialogoPanel = document.querySelector('#panel-dia');

const calendario = crearCalendario(document.querySelector('#calendario'), {
  alSeleccionar: (iso) => panel.abrir(iso),
  pintarCelda: (iso, contenedor) => {
    pintarCelda(iso, contenedor);
    pintarFestivo(iso, contenedor);
  },
  pintarDia: (iso, cuerpo) => {
    pintarFestivo(iso, cuerpo);
    pintarDia(iso, cuerpo);
  },
  decorarDia: (iso, boton, info) => {
    decorarFestivo(iso, boton);
    decorarDia(iso, boton, info);
  },
  // La etiqueta accesible de cada día resume festivo, entradas y commits
  describirDia: (iso) => describirFestivo(iso) + describirDia(iso) + describirCommits(iso),
});

const panel = crearPanelDia(dialogoPanel, {
  // Al cerrar el panel, el foco vuelve al día del calendario
  alCerrar: () => calendario.enfocarSeleccionado(),
  pintarCommits: pintarCommitsDelDia,
});

const formulario = crearFormulario(document.querySelector('#dialogo-entrada'), {
  alBorrar: borrarConDeshacer,
});

/** Nueva entrada con el día por defecto (hoy o el día 1 del mes que se ve). */
function nuevaEntrada() {
  formulario.abrir({ fecha: calendario.fechaParaNueva() });
}

/** Lleva el calendario a un día y, salvo que se diga lo contrario, abre su panel. */
function irADia(iso, { soloSeleccionar = false } = {}) {
  calendario.seleccionar(iso);
  if (!soloSeleccionar) panel.abrir(iso);
}

const paleta = crearPaleta(document.querySelector('#paleta'), {
  fechaPorDefecto: () => calendario.fechaParaNueva(),
  alAbrirDia: irADia,
});

iniciarAtajos({
  abrirPaleta: paleta.abrir,
  anterior: calendario.anterior,
  siguiente: calendario.siguiente,
  irAHoy: calendario.irAHoy,
  nueva: nuevaEntrada,
});

// Los festivos llegan de un JSON: cuando están, se repinta el calendario
cargarFestivos().then(() => conservarFoco(() => calendario.render()));

pintarProximos(zonaProximos);

// -----------------------------------------------------------------------------
// Datos de GitHub: se pinta primero el estado "cargando" y luego los datos
// -----------------------------------------------------------------------------

function pintarGitHub() {
  pintarPieCalendario(piePagina);
  pintarRacha(zonaRacha);
  pintarRepos(zonaRepos);
}

pintarGitHub();
cargarDatosGitHub().then(() => {
  pintarGitHub();
  conservarFoco(() => {
    calendario.render();
    panel.refrescar();
  });
});

// -----------------------------------------------------------------------------
// Cuando cambian las entradas, se repinta todo lo que las muestra
// -----------------------------------------------------------------------------

E.suscribir(({ error }) => {
  if (error) aviso(error, { error: true });

  conservarFoco(() => {
    calendario.render();
    panel.refrescar();
    pintarProximos(zonaProximos);

// -----------------------------------------------------------------------------
// Datos de GitHub: se pinta primero el estado "cargando" y luego los datos
// -----------------------------------------------------------------------------

function pintarGitHub() {
  pintarPieCalendario(piePagina);
  pintarRacha(zonaRacha);
  pintarRepos(zonaRepos);
}

pintarGitHub();
cargarDatosGitHub().then(() => {
  pintarGitHub();
  conservarFoco(() => {
    calendario.render();
    panel.refrescar();
  });
});
  });

  // Si el control con foco desapareció (p. ej. al borrar), el foco se queda en el panel
  if (dialogoPanel.open && !dialogoPanel.contains(document.activeElement)) {
    dialogoPanel.querySelector('[data-accion="nueva"]').focus();
  }
});

function borrarConDeshacer(id) {
  const entrada = E.borrar(id);
  if (!entrada) return;
  aviso(`«${entrada.titulo}» borrada.`, {
    accion: 'Deshacer',
    alPulsar: () => E.restaurar(entrada),
  });
}

// -----------------------------------------------------------------------------
// Acciones de las entradas (delegadas: los botones se recrean al repintar)
// -----------------------------------------------------------------------------

document.addEventListener('click', (evento) => {
  const control = evento.target.closest('[data-accion]');
  if (!control) return;
  const id = control.closest('[data-id]')?.dataset.id;

  switch (control.dataset.accion) {
    case 'nueva':
      // Desde el panel o la semana se usa ese día; desde la cabecera, el día por defecto
      if (control.dataset.fechaNueva) formulario.abrir({ fecha: control.dataset.fechaNueva });
      else nuevaEntrada();
      break;
    case 'paleta':
      paleta.abrir();
      break;
    case 'editar':
      formulario.abrir({ id });
      break;
    case 'borrar':
      borrarConDeshacer(id);
      break;
    case 'abrir-dia':
      irADia(control.dataset.dia);
      break;
    // Otras acciones (hoy, anterior, cerrar...) las gestiona su propio módulo
  }
});

document.addEventListener('change', (evento) => {
  if (evento.target.dataset.accion !== 'alternar') return;
  E.alternarHecha(evento.target.closest('[data-id]').dataset.id);
});

// -----------------------------------------------------------------------------
// Arrastrar entradas entre días (vista de semana)
// -----------------------------------------------------------------------------

const cuerpoCalendario = document.querySelector('[data-cal="cuerpo"]');

cuerpoCalendario.addEventListener('dragstart', (evento) => {
  const tarjeta = evento.target.closest('.entrada[data-id]');
  if (!tarjeta) return;
  evento.dataTransfer.setData('text/plain', tarjeta.dataset.id);
  evento.dataTransfer.effectAllowed = 'move';
  tarjeta.classList.add('arrastrando');
});

cuerpoCalendario.addEventListener('dragend', (evento) => {
  evento.target.closest?.('.entrada')?.classList.remove('arrastrando');
});

cuerpoCalendario.addEventListener('dragover', (evento) => {
  const zona = evento.target.closest('[data-dia]');
  if (!zona) return;
  evento.preventDefault(); // necesario para permitir soltar
  zona.classList.add('soltar-aqui');
});

cuerpoCalendario.addEventListener('dragleave', (evento) => {
  const zona = evento.target.closest('[data-dia]');
  if (zona && !zona.contains(evento.relatedTarget)) zona.classList.remove('soltar-aqui');
});

cuerpoCalendario.addEventListener('drop', (evento) => {
  const zona = evento.target.closest('[data-dia]');
  if (!zona) return;
  evento.preventDefault();
  zona.classList.remove('soltar-aqui');
  const id = evento.dataTransfer.getData('text/plain');
  if (id && E.buscarPorId(id)?.fecha !== zona.dataset.dia) {
    E.actualizar(id, { fecha: zona.dataset.dia });
  }
});

// -----------------------------------------------------------------------------
// Copia de seguridad
// -----------------------------------------------------------------------------

document.querySelector('#exportar').addEventListener('click', () => {
  exportarJSON(E.todas(), F.hoyISO());
  aviso('Copia de seguridad descargada.');
});

const inputArchivo = document.querySelector('#archivo-importar');
document.querySelector('#importar').addEventListener('click', () => inputArchivo.click());

inputArchivo.addEventListener('change', async () => {
  const archivo = inputArchivo.files[0];
  inputArchivo.value = ''; // permite volver a elegir el mismo archivo
  if (!archivo) return;

  try {
    const nuevas = await leerCopiaJSON(archivo);
    const actuales = E.todas().length;
    const mensaje = `Ahora tienes ${contar(actuales)}. Se sustituirán por ${contar(nuevas.length)} de la copia. ¿Continuar?`;
    if (actuales > 0 && !confirm(mensaje)) return;

    E.reemplazarTodas(nuevas);
    aviso(`Copia restaurada: ${contar(nuevas.length)}.`);
  } catch (error) {
    aviso(error.message, { error: true });
  }
});

// -----------------------------------------------------------------------------
// Calendarios externos: exportar a Google Calendar e importar de Moodle
// -----------------------------------------------------------------------------

document.querySelector('#exportar-ics').addEventListener('click', () => {
  const hoy = F.hoyISO();
  const pendientes = E.todas().filter((e) => (e.tipo === 'examen' || e.tipo === 'entrega') && e.fecha >= hoy);
  if (pendientes.length === 0) {
    aviso('No hay exámenes ni entregas pendientes que exportar.');
    return;
  }
  descargarICS(pendientes, `examenes-entregas-${hoy}.ics`);
  aviso(`Exportados ${pendientes.length} exámenes y entregas.`);
});

const inputMoodle = document.querySelector('#archivo-moodle');
document.querySelector('#importar-moodle').addEventListener('click', () => inputMoodle.click());

inputMoodle.addEventListener('change', async () => {
  const archivo = inputMoodle.files[0];
  inputMoodle.value = '';
  if (!archivo) return;

  const eventos = leerEventosICS(await archivo.text());
  if (eventos.length === 0) {
    aviso('No se han encontrado eventos en ese archivo.', { error: true });
    return;
  }

  const { nuevas, actualizadas } = E.importarExternas(
    eventos.map((ev) => ({
      ...ev,
      tipo: tipoEventoMoodle(ev),
      // Moodle a veces manda HTML en la descripción: se queda solo el texto
      descripcion: ev.descripcion.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000),
    })),
    'moodle',
  );
  if (nuevas === 0 && actualizadas === 0) {
    aviso('Moodle: ya tenías todo al día.');
  } else {
    aviso(`Moodle: ${contar(nuevas)} ${nuevas === 1 ? 'nueva' : 'nuevas'}, ${actualizadas} ${actualizadas === 1 ? 'actualizada' : 'actualizadas'}.`);
  }
});

/** '1 entrada', '3 entradas' */
function contar(n) {
  return `${n} ${n === 1 ? 'entrada' : 'entradas'}`;
}

// -----------------------------------------------------------------------------
// PWA: funcionamiento sin conexión, avisos de red y acceso directo
// -----------------------------------------------------------------------------

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => {
    console.warn('No se pudo registrar el service worker:', error);
  });
}

window.addEventListener('offline', () => aviso('Sin conexión. Ves los últimos datos guardados.'));
window.addEventListener('online', () => aviso('Conexión recuperada.'));
if (!navigator.onLine) aviso('Sin conexión. Ves los últimos datos guardados.');

// Acceso directo "Nueva entrada" de la app instalada (manifest → shortcuts)
const parametros = new URLSearchParams(location.search);
if (parametros.get('accion') === 'nueva') {
  history.replaceState(null, '', location.pathname); // limpia la URL
  nuevaEntrada();
}
