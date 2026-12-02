// formulario.js — Diálogo para crear y editar entradas.

import * as E from './entradas.js';
import { aviso } from './ui.js';

export function crearFormulario(dialogo, { alBorrar }) {
  const form = dialogo.querySelector('form');
  const titulo = dialogo.querySelector('#form-titulo');
  const botonBorrar = dialogo.querySelector('[data-accion="borrar-form"]');
  const campoLimite = form.elements.limite;
  let idEditando = null;

  /** Muestra u oculta los campos que solo aplican a algunos tipos. */
  function ajustarCampos() {
    const tipo = form.elements.tipo.value;
    dialogo.querySelectorAll('[data-solo]').forEach((campo) => {
      campo.hidden = campo.dataset.solo !== tipo;
    });
  }

  /**
   * Abre el diálogo.
   * @param {object} opciones  { fecha } para crear, o { id } para editar
   */
  function abrir({ fecha, id } = {}) {
    form.reset();
    idEditando = id ?? null;
    const entrada = id ? E.buscarPorId(id) : null;

    if (entrada) {
      titulo.textContent = 'Editar entrada';
      form.elements.tipo.value = entrada.tipo;
      form.elements.titulo.value = entrada.titulo;
      form.elements.fecha.value = entrada.fecha;
      form.elements.hora.value = entrada.hora ?? '';
      campoLimite.value = entrada.limite ?? '';
      form.elements.texto.value = entrada.texto;
    } else {
      titulo.textContent = 'Nueva entrada';
      form.elements.tipo.value = 'tarea';
      form.elements.fecha.value = fecha;
    }

    botonBorrar.hidden = !entrada;
    ajustarCampos();
    dialogo.showModal();
    form.elements.titulo.focus();
  }

  form.addEventListener('change', (evento) => {
    if (evento.target.name === 'tipo') ajustarCampos();
  });

  // El límite de una tarea no puede ser anterior a su día
  form.addEventListener('input', () => {
    const fecha = form.elements.fecha.value;
    const limite = campoLimite.value;
    campoLimite.setCustomValidity(
      limite && fecha && limite < fecha ? 'El límite no puede ser anterior al día de la tarea.' : '',
    );
  });

  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    if (!form.reportValidity()) return;

    const datos = {
      tipo: form.elements.tipo.value,
      titulo: form.elements.titulo.value,
      fecha: form.elements.fecha.value,
      hora: form.elements.hora.value,
      limite: campoLimite.value,
      texto: form.elements.texto.value,
    };

    try {
      if (idEditando) E.actualizar(idEditando, datos);
      else E.crear(datos);
      dialogo.close();
    } catch (error) {
      // Si algo falla, se avisa en vez de no hacer nada en silencio
      console.error(error);
      aviso(`No se ha podido guardar: ${error.message}`, { error: true });
    }
  });

  dialogo.querySelector('[data-accion="cancelar"]').addEventListener('click', () => dialogo.close());

  botonBorrar.addEventListener('click', () => {
    dialogo.close();
    alBorrar(idEditando);
  });

  return { abrir };
}
