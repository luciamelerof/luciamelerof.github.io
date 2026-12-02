// ui.js — Utilidades de interfaz. De momento: el interruptor de tema.

const CLAVE_TEMA = 'agenda.tema';
const consultaOscuro = matchMedia('(prefers-color-scheme: dark)');

/** Devuelve el tema que se ve ahora mismo: 'light' o 'dark'. */
function temaActual() {
  const elegido = document.documentElement.dataset.theme;
  if (elegido) return elegido;
  return consultaOscuro.matches ? 'dark' : 'light';
}

/**
 * Conecta el botón de tema.
 * El botón tiene aria-label fijo ("Modo oscuro") y aria-pressed indica si está activo.
 * @param {HTMLButtonElement} boton
 */
export function iniciarTema(boton) {
  const actualizarBoton = () => {
    const oscuro = temaActual() === 'dark';
    boton.setAttribute('aria-pressed', String(oscuro));
    // En oscuro se muestra el sol (para volver a claro) y viceversa
    boton.querySelector('use').setAttribute('href', `assets/icons.svg#${oscuro ? 'sun' : 'moon'}`);
  };

  boton.addEventListener('click', () => {
    const nuevo = temaActual() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nuevo;
    try {
      localStorage.setItem(CLAVE_TEMA, nuevo);
    } catch {
      // Si localStorage no está disponible, el cambio dura hasta recargar
    }
    actualizarBoton();
  });

  // Si cambia el tema del sistema y no hay elección manual, se actualiza el icono
  consultaOscuro.addEventListener('change', actualizarBoton);
  actualizarBoton();
}
