// paleta.js — Ctrl+K: añadido rápido en lenguaje natural + búsqueda de entradas.
// Escribes una frase: la primera opción crea la entrada interpretada y debajo
// aparecen las entradas que coinciden. ↑ ↓ para moverse, Enter para elegir.
//
// Accesibilidad: patrón "combobox" de WAI-ARIA. El foco se queda en el campo
// de texto y aria-activedescendant indica qué opción está marcada.

import * as E from './entradas.js';
import * as F from './fechas.js';
import { interpretar } from './lenguaje-natural.js';
import { crear, icono, aviso } from './ui.js';

export function crearPaleta(dialogo, { fechaPorDefecto, alAbrirDia }) {
  const campo = dialogo.querySelector('[data-paleta="campo"]');
  const lista = dialogo.querySelector('[data-paleta="lista"]');
  const ayuda = dialogo.querySelector('[data-paleta="ayuda"]');

  let opciones = []; // [{ nodo, ejecutar }]
  let activa = 0;

  function abrir() {
    campo.value = '';
    actualizar();
    dialogo.showModal();
    campo.focus();
  }

  function cerrar() {
    dialogo.close();
  }

  // ---------------------------------------------------------------------------
  // Opciones
  // ---------------------------------------------------------------------------

  function actualizar() {
    const texto = campo.value.trim();
    const hoy = F.hoyISO();
    opciones = [];
    lista.replaceChildren();
    ayuda.hidden = texto !== '';

    if (texto === '') {
      marcar(-1);
      return;
    }

    // 1. Crear la entrada que se ha entendido
    const propuesta = interpretar(texto, hoy, fechaPorDefecto());
    if (propuesta.titulo) {
      const nodo = opcion('paleta-crear', 'opcion--crear');
      nodo.append(
        crear('span', 'opcion__accion', 'Crear'),
        chip(icono(E.TIPOS[propuesta.tipo].icono), E.TIPOS[propuesta.tipo].nombre, `tipo--${propuesta.tipo}`),
        crear('span', 'opcion__titulo', propuesta.titulo),
        crear('span', 'opcion__fecha mono', textoFecha(propuesta.fecha, propuesta.hora, hoy)),
      );
      agregar(nodo, () => {
        const entrada = E.crear({ ...propuesta, texto: '', limite: null });
        cerrar();
        aviso(`Creada: ${entrada.titulo} · ${textoFecha(entrada.fecha, entrada.hora, hoy)}`);
        alAbrirDia(entrada.fecha, { soloSeleccionar: true });
      });
    }

    // 2. Entradas que coinciden con la búsqueda
    const resultados = E.buscar(texto, hoy);
    if (resultados.length) {
      const separador = crear('li', 'paleta__grupo', 'Entradas');
      separador.setAttribute('role', 'presentation');
      lista.append(separador);
    }
    resultados.forEach((entrada, i) => {
      const nodo = opcion(`paleta-res-${i}`, `tipo--${entrada.tipo}`);
      nodo.append(
        icono(E.TIPOS[entrada.tipo].icono),
        crear('span', 'opcion__titulo', entrada.titulo),
        crear('span', 'opcion__fecha mono', textoFecha(entrada.fecha, entrada.hora, hoy)),
      );
      agregar(nodo, () => {
        cerrar();
        alAbrirDia(entrada.fecha);
      });
    });

    if (opciones.length === 0) {
      const vacio = crear('li', 'paleta__vacio', 'No hay coincidencias.');
      vacio.setAttribute('role', 'presentation');
      lista.append(vacio);
    }
    marcar(0);
  }

  function opcion(id, clase) {
    const nodo = crear('li', `opcion ${clase}`);
    nodo.id = id;
    nodo.setAttribute('role', 'option');
    return nodo;
  }

  function chip(svg, texto, clase) {
    const nodo = crear('span', `opcion__chip ${clase}`);
    nodo.append(svg, crear('span', '', texto));
    return nodo;
  }

  function agregar(nodo, ejecutar) {
    const indice = opciones.length;
    // mousedown + preventDefault: el clic no quita el foco del campo
    nodo.addEventListener('mousedown', (evento) => evento.preventDefault());
    nodo.addEventListener('click', () => opciones[indice].ejecutar());
    nodo.addEventListener('mousemove', () => marcar(indice));
    lista.append(nodo);
    opciones.push({ nodo, ejecutar });
  }

  function marcar(indice) {
    activa = indice;
    opciones.forEach((o, i) => o.nodo.setAttribute('aria-selected', String(i === indice)));
    if (indice >= 0 && opciones[indice]) {
      campo.setAttribute('aria-activedescendant', opciones[indice].nodo.id);
      opciones[indice].nodo.scrollIntoView({ block: 'nearest' });
    } else {
      campo.removeAttribute('aria-activedescendant');
    }
  }

  // ---------------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------------

  campo.addEventListener('input', actualizar);

  campo.addEventListener('keydown', (evento) => {
    if (evento.key === 'ArrowDown' && opciones.length) {
      evento.preventDefault();
      marcar((activa + 1) % opciones.length);
    } else if (evento.key === 'ArrowUp' && opciones.length) {
      evento.preventDefault();
      marcar((activa - 1 + opciones.length) % opciones.length);
    } else if (evento.key === 'Enter') {
      evento.preventDefault();
      opciones[activa]?.ejecutar();
    }
  });

  // Clic fuera del recuadro: cerrar
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) cerrar();
  });

  return { abrir };
}

/** 'hoy · 10:00', 'mañana', 'vie 4 dic', '15 ene 2027'. */
function textoFecha(iso, hora, hoy) {
  const dias = F.diasEntre(hoy, iso);
  let texto;
  if (dias === 0) texto = 'hoy';
  else if (dias === 1) texto = 'mañana';
  else {
    const { dia, anio } = F.partes(iso);
    texto = `${F.DIAS_CORTOS[F.diaSemana(iso)]} ${dia} ${F.mesCorto(iso)}`;
    if (anio !== F.partes(hoy).anio) texto += ` ${anio}`;
  }
  return hora ? `${texto} · ${hora}` : texto;
}
