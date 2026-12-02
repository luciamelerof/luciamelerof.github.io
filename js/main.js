// main.js — Punto de entrada: arranca los módulos de la página.

import { iniciarTema } from './ui.js';
import { crearCalendario } from './calendario.js';

iniciarTema(document.querySelector('#boton-tema'));

// De momento seleccionar un día no hace nada más; en la fase 4 abrirá su panel
crearCalendario(document.querySelector('#calendario'));
