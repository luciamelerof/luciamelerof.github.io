// calendario.js — Vistas de mes y semana, navegación y selección de día.
//
// Todo el estado sale de dos datos: la vista ('mes' | 'semana') y el día
// seleccionado. El periodo que se muestra es siempre el que contiene ese día.
//
// Teclado dentro del calendario (patrón "roving tabindex": solo el día
// seleccionado recibe Tab; las flechas mueven la selección):
//   ← →  día anterior / siguiente      ↑ ↓  semana anterior / siguiente
//   Inicio / Fin  lunes / domingo       RePág / AvPág  mes anterior / siguiente

import * as F from './fechas.js';

const CLAVE_VISTA = 'agenda.vista';

/**
 * @param {HTMLElement} raiz  sección que contiene la barra y el cuerpo del calendario
 * @param {object} opciones
 * @param {(iso: string) => void} opciones.alSeleccionar  al pulsar un día
 * @param {(iso: string, contenedor: HTMLElement) => void} opciones.pintarCelda  rellena una celda del mes
 * @param {(iso: string, cuerpo: HTMLElement) => void} opciones.pintarDia  rellena un día de la semana
 * @param {(iso: string) => string} opciones.describirDia  texto extra para la etiqueta accesible
 * @param {(iso: string, boton: HTMLElement, info: object) => void} opciones.decorarDia  heatmap de commits
 */
export function crearCalendario(raiz, {
  alSeleccionar = () => {},
  pintarCelda = () => {},
  pintarDia = () => {},
  describirDia = () => '',
  decorarDia = () => {},
} = {}) {
  const el = {
    titulo: raiz.querySelector('[data-cal="titulo"]'),
    subtitulo: raiz.querySelector('[data-cal="subtitulo"]'),
    cuerpo: raiz.querySelector('[data-cal="cuerpo"]'),
    anterior: raiz.querySelector('[data-accion="anterior"]'),
    siguiente: raiz.querySelector('[data-accion="siguiente"]'),
    hoy: raiz.querySelector('[data-accion="hoy"]'),
    botonesVista: raiz.querySelectorAll('[data-vista]'),
  };

  const estado = {
    vista: leerVista(),
    seleccionado: F.hoyISO(),
    hoy: F.hoyISO(),
    periodoPintado: '', // para animar solo cuando cambia el mes o la semana
  };

  // ---------------------------------------------------------------------------
  // Pintado
  // ---------------------------------------------------------------------------

  function render({ enfocar = false } = {}) {
    estado.hoy = F.hoyISO();
    const periodo = clavePeriodo();

    pintarCabecera(periodo);

    const vista = estado.vista === 'mes' ? pintarMes() : pintarSemana();
    if (periodo !== estado.periodoPintado) vista.classList.add('cal-animar');
    el.cuerpo.replaceChildren(vista);
    estado.periodoPintado = periodo;

    if (enfocar) el.cuerpo.querySelector('[tabindex="0"]')?.focus();
  }

  /** Identifica el periodo visible: 'mes:2026-12' o 'semana:2026-11-30'. */
  function clavePeriodo() {
    return estado.vista === 'mes'
      ? `mes:${estado.seleccionado.slice(0, 7)}`
      : `semana:${F.inicioSemana(estado.seleccionado)}`;
  }

  function pintarCabecera(periodo) {
    const esMes = estado.vista === 'mes';

    // El título es una región aria-live: solo se toca si cambia el periodo,
    // para que el lector de pantalla no lo repita al moverse con las flechas
    if (periodo !== estado.periodoPintado) {
      el.titulo.replaceChildren(...textoTitulo());
    }

    el.subtitulo.textContent = esMes
      ? `Hoy es ${F.formatoLargo(estado.hoy)}`
      : `Semana ${F.semanaISO(estado.seleccionado)} · ${textoRangoSemana()}`;

    el.anterior.setAttribute('aria-label', esMes ? 'Mes anterior' : 'Semana anterior');
    el.siguiente.setAttribute('aria-label', esMes ? 'Mes siguiente' : 'Semana siguiente');
    el.botonesVista.forEach((boton) => {
      boton.setAttribute('aria-pressed', String(boton.dataset.vista === estado.vista));
    });
  }

  /** Devuelve nodos: 'Diciembre ' + <span>2026</span>, o el rango si la semana cruza meses. */
  function textoTitulo() {
    let inicio = estado.seleccionado;
    let fin = estado.seleccionado;
    if (estado.vista === 'semana') {
      inicio = F.inicioSemana(estado.seleccionado);
      fin = F.sumarDias(inicio, 6);
    }
    const a = F.partes(inicio);
    const b = F.partes(fin);
    const anio = (texto) => {
      const span = document.createElement('span');
      span.className = 'cal-titulo__anio';
      span.textContent = texto;
      return span;
    };

    if (a.mes === b.mes) return [`${F.nombreMes(a.anio, a.mes)} `, anio(a.anio)];
    if (a.anio === b.anio) {
      return [`${F.nombreMes(a.anio, a.mes)} – ${F.nombreMes(b.anio, b.mes)} `, anio(a.anio)];
    }
    return [`${F.nombreMes(a.anio, a.mes)} `, anio(a.anio), ` – ${F.nombreMes(b.anio, b.mes)} `, anio(b.anio)];
  }

  /** '30 nov – 6 dic' */
  function textoRangoSemana() {
    const inicio = F.inicioSemana(estado.seleccionado);
    const fin = F.sumarDias(inicio, 6);
    const corto = (iso) => `${F.partes(iso).dia} ${F.mesCorto(iso)}`;
    return `${corto(inicio)} – ${corto(fin)}`;
  }

  function pintarMes() {
    const { anio, mes } = F.partes(estado.seleccionado);

    const grid = crear('div', 'mes');
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-labelledby', el.titulo.id);

    // Fila de cabecera: LUN MAR ...
    const cabecera = crear('div', 'mes__fila mes__fila--cabecera');
    cabecera.setAttribute('role', 'row');
    F.DIAS_CORTOS.forEach((corto, i) => {
      const celda = crear('div', 'mes__cabecera');
      celda.setAttribute('role', 'columnheader');
      celda.innerHTML = `<span aria-hidden="true">${corto}</span><span class="visually-hidden">${F.DIAS_LARGOS[i]}</span>`;
      cabecera.append(celda);
    });
    grid.append(cabecera);

    // Una fila por semana
    for (const semana of F.semanasDelMes(anio, mes)) {
      const fila = crear('div', 'mes__fila');
      fila.setAttribute('role', 'row');
      for (const iso of semana) {
        fila.append(celdaMes(iso, F.partes(iso).mes !== mes));
      }
      grid.append(fila);
    }
    return grid;
  }

  function celdaMes(iso, fueraDeMes) {
    const celda = celdaBase(iso);

    const boton = botonDia(iso, 'celda');
    if (fueraDeMes) boton.classList.add('celda--fuera');
    if (F.diaSemana(iso) >= 5) boton.classList.add('celda--finde');

    const numero = crear('span', 'celda__num');
    numero.setAttribute('aria-hidden', 'true');
    const { dia } = F.partes(iso);
    // El día 1 lleva el mes abreviado, como en una agenda de papel
    numero.textContent = String(dia);
    if (dia === 1) {
      const mesCorto = crear('span', 'celda__mes');
      mesCorto.textContent = ` ${F.mesCorto(iso)}`;
      numero.append(mesCorto);
    }

    // Marcas de entradas (y commits en la fase 6). Se ocultan al lector de
    // pantalla porque el resumen ya va en la etiqueta del botón.
    const contenido = crear('span', 'celda__contenido');
    contenido.setAttribute('aria-hidden', 'true');
    pintarCelda(iso, contenido);
    boton.setAttribute('aria-label', boton.getAttribute('aria-label') + describirDia(iso));

    boton.append(numero, contenido);
    decorarDia(iso, boton, { fueraDeMes });
    celda.append(boton);
    return celda;
  }

  function pintarSemana() {
    const inicio = F.inicioSemana(estado.seleccionado);

    const grid = crear('div', 'semana');
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-labelledby', el.titulo.id);

    const fila = crear('div', 'semana__fila');
    fila.setAttribute('role', 'row');

    for (let i = 0; i < 7; i++) {
      const iso = F.sumarDias(inicio, i);
      const celda = celdaBase(iso);
      celda.classList.add('dia');
      if (i >= 5) celda.classList.add('dia--finde');

      const boton = botonDia(iso, 'dia__cabecera');
      boton.innerHTML = `
        <span class="dia__nombre" aria-hidden="true">${F.DIAS_CORTOS[i]}</span>
        <span class="dia__num" aria-hidden="true">${F.partes(iso).dia}</span>`;

      decorarDia(iso, boton, {});

      // Entradas del día. data-dia permite soltar aquí entradas arrastradas
      const cuerpo = crear('div', 'dia__cuerpo');
      cuerpo.dataset.dia = iso;
      pintarDia(iso, cuerpo);
      boton.setAttribute('aria-label', boton.getAttribute('aria-label') + describirDia(iso));

      celda.append(boton, cuerpo);
      fila.append(celda);
    }
    grid.append(fila);
    return grid;
  }

  /** Celda de rejilla común a las dos vistas. */
  function celdaBase(iso) {
    const celda = crear('div');
    celda.setAttribute('role', 'gridcell');
    celda.setAttribute('aria-selected', String(iso === estado.seleccionado));
    return celda;
  }

  /** Botón de un día, con su etiqueta accesible y el tabindex móvil. */
  function botonDia(iso, clase) {
    const boton = crear('button', clase);
    boton.type = 'button';
    boton.dataset.fecha = iso;
    boton.tabIndex = iso === estado.seleccionado ? 0 : -1;

    let etiqueta = F.formatoLargo(iso);
    if (iso === estado.hoy) {
      etiqueta += ', hoy';
      boton.setAttribute('aria-current', 'date');
      boton.classList.add(`${clase}--hoy`);
    }
    boton.setAttribute('aria-label', etiqueta);
    return boton;
  }

  // ---------------------------------------------------------------------------
  // Acciones
  // ---------------------------------------------------------------------------

  function seleccionar(iso, opciones) {
    estado.seleccionado = iso;
    render(opciones);
  }

  function mover(sentido) {
    const nuevo = estado.vista === 'mes'
      ? F.sumarMeses(estado.seleccionado, sentido)
      : F.sumarDias(estado.seleccionado, 7 * sentido);
    seleccionar(nuevo);
  }

  const api = {
    anterior: () => mover(-1),
    siguiente: () => mover(1),
    irAHoy: () => seleccionar(F.hoyISO()),
    seleccionar: (iso) => seleccionar(iso),
    enfocarSeleccionado: () => el.cuerpo.querySelector('[tabindex="0"]')?.focus(),
    cambiarVista(vista) {
      estado.vista = vista;
      guardarVista(vista);
      render();
    },
    get seleccionado() {
      return estado.seleccionado;
    },
    /**
     * Día por defecto para una entrada nueva creada sin elegir día:
     * hoy si se está viendo el periodo actual; si no, el día 1 del mes
     * que se ve (o el lunes, en la vista de semana).
     */
    fechaParaNueva() {
      const hoy = F.hoyISO();
      if (estado.vista === 'mes') {
        const mesVisible = estado.seleccionado.slice(0, 7); // 'AAAA-MM'
        return hoy.startsWith(mesVisible) ? hoy : `${mesVisible}-01`;
      }
      const lunes = F.inicioSemana(estado.seleccionado);
      return lunes === F.inicioSemana(hoy) ? hoy : lunes;
    },
    render,
  };

  // ---------------------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------------------

  el.anterior.addEventListener('click', api.anterior);
  el.siguiente.addEventListener('click', api.siguiente);
  el.hoy.addEventListener('click', api.irAHoy);
  el.botonesVista.forEach((boton) => {
    boton.addEventListener('click', () => api.cambiarVista(boton.dataset.vista));
  });

  // Clic en un día (delegado: los botones se recrean en cada pintado)
  el.cuerpo.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-fecha]');
    if (!boton) return;
    seleccionar(boton.dataset.fecha, { enfocar: true });
    alSeleccionar(boton.dataset.fecha);
  });

  el.cuerpo.addEventListener('keydown', (evento) => {
    const boton = evento.target.closest('[data-fecha]');
    if (!boton) return;

    const iso = boton.dataset.fecha;
    const destinos = {
      ArrowLeft: () => F.sumarDias(iso, -1),
      ArrowRight: () => F.sumarDias(iso, 1),
      ArrowUp: () => F.sumarDias(iso, -7),
      ArrowDown: () => F.sumarDias(iso, 7),
      Home: () => F.inicioSemana(iso),
      End: () => F.sumarDias(F.inicioSemana(iso), 6),
      PageUp: () => F.sumarMeses(iso, -1),
      PageDown: () => F.sumarMeses(iso, 1),
    };
    const destino = destinos[evento.key];
    if (!destino) return;

    evento.preventDefault();
    seleccionar(destino(), { enfocar: true });
  });

  // Si la pestaña se queda abierta pasada la medianoche, "hoy" se actualiza solo
  const comprobarCambioDeDia = () => {
    if (F.hoyISO() !== estado.hoy) render();
  };
  setInterval(comprobarCambioDeDia, 60_000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) comprobarCambioDeDia();
  });

  render();
  return api;
}

// -----------------------------------------------------------------------------
// Utilidades internas
// -----------------------------------------------------------------------------

function crear(etiqueta, clase) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  return nodo;
}

function leerVista() {
  try {
    return localStorage.getItem(CLAVE_VISTA) === 'semana' ? 'semana' : 'mes';
  } catch {
    return 'mes';
  }
}

function guardarVista(vista) {
  try {
    localStorage.setItem(CLAVE_VISTA, vista);
  } catch {
    // Sin localStorage la vista no se recuerda, pero todo funciona
  }
}
