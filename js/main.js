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
import { iniciarTema, aviso, conservarFoco } from './ui.js';

iniciarTema(document.querySelector('#boton-tema'));

const zonaProximos = document.querySelector('[data-proximos]');
const zonaRacha = document.querySelector('[data-racha]');
const zonaRepos = document.querySelector('[data-repos]');
const piePagina = document.querySelector('[data-cal-pie]');
const dialogoPanel = document.querySelector('#panel-dia');

const calendario = crearCalendario(document.querySelector('#calendario'), {
  alSeleccionar: (iso) => panel.abrir(iso),
  pintarCelda,
  pintarDia,
  decorarDia,
  // La etiqueta accesible de cada día resume entradas y commits
  describirDia: (iso) => describirDia(iso) + describirCommits(iso),
});

const panel = crearPanelDia(dialogoPanel, {
  // Al cerrar el panel, el foco vuelve al día del calendario
  alCerrar: () => calendario.enfocarSeleccionado(),
  pintarCommits: pintarCommitsDelDia,
});

const formulario = crearFormulario(document.querySelector('#dialogo-entrada'), {
  alBorrar: borrarConDeshacer,
});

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
      formulario.abrir({ fecha: control.dataset.fechaNueva ?? calendario.fechaParaNueva() });
      break;
    case 'editar':
      formulario.abrir({ id });
      break;
    case 'borrar':
      borrarConDeshacer(id);
      break;
    case 'abrir-dia':
      calendario.seleccionar(control.dataset.dia);
      panel.abrir(control.dataset.dia);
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

/** '1 entrada', '3 entradas' */
function contar(n) {
  return `${n} ${n === 1 ? 'entrada' : 'entradas'}`;
}
