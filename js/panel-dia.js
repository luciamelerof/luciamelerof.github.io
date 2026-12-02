// panel-dia.js — Panel lateral con todo lo de un día: entradas (y commits en la fase 6).

import * as E from './entradas.js';
import * as F from './fechas.js';
import { crear } from './ui.js';
import { tarjetaEntrada } from './vista-entradas.js';

/**
 * @param {HTMLDialogElement} dialogo
 * @param {object} opciones
 * @param {() => void} opciones.alCerrar
 * @param {(iso: string, contenedor: HTMLElement) => void} opciones.pintarCommits
 */
export function crearPanelDia(dialogo, { alCerrar, pintarCommits = () => {} }) {
  const titulo = dialogo.querySelector('#panel-titulo');
  const diaSemana = dialogo.querySelector('[data-panel="dia-semana"]');
  const lista = dialogo.querySelector('[data-panel="entradas"]');
  const botonNueva = dialogo.querySelector('[data-accion="nueva"]');
  const commits = dialogo.querySelector('[data-panel="commits"]');
  let diaAbierto = null;

  function pintar() {
    if (!diaAbierto) return;
    const { dia } = F.partes(diaAbierto);
    diaSemana.textContent = F.DIAS_LARGOS[F.diaSemana(diaAbierto)];
    titulo.textContent = `${dia} de ${F.nombreMes(F.partes(diaAbierto).anio, F.partes(diaAbierto).mes).toLowerCase()}`;
    botonNueva.dataset.fechaNueva = diaAbierto;

    const entradas = E.delDia(diaAbierto);
    if (entradas.length === 0) {
      lista.replaceChildren(crear('p', 'vacio', 'Día libre.'));
    } else {
      lista.replaceChildren(...entradas.map((e) => tarjetaEntrada(e, { detalle: true })));
    }

    pintarCommits(diaAbierto, commits);
  }

  function abrir(iso) {
    diaAbierto = iso;
    pintar();
    if (!dialogo.open) dialogo.showModal();
  }

  // Cerrar con la X o haciendo clic fuera del panel (en el fondo)
  dialogo.querySelector('[data-accion="cerrar"]').addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) dialogo.close();
  });
  dialogo.addEventListener('close', () => {
    diaAbierto = null;
    alCerrar();
  });

  return {
    abrir,
    refrescar: pintar,
  };
}
