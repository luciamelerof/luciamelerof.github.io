// almacenamiento.js — Guardar y cargar las entradas en localStorage,
// y exportar/importar una copia de seguridad en JSON.

const CLAVE = 'agenda.datos';
const VERSION = 1;

const TIPOS_VALIDOS = ['tarea', 'nota', 'entrega', 'examen'];
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^\d{2}:\d{2}$/;

/** Lee las entradas guardadas. Si no hay nada o está dañado, devuelve []. */
export function cargarEntradas() {
  try {
    const texto = localStorage.getItem(CLAVE);
    if (!texto) return [];
    return validarEntradas(JSON.parse(texto).entradas);
  } catch (error) {
    console.warn('No se pudieron leer las entradas guardadas:', error);
    return [];
  }
}

/** Guarda todas las entradas. Lanza un error si el navegador no deja guardar. */
export function guardarEntradas(entradas) {
  localStorage.setItem(CLAVE, JSON.stringify({ version: VERSION, entradas }));
}

/** Avisa cuando otra pestaña cambia los datos. */
export function alCambiarEnOtraPestana(funcion) {
  window.addEventListener('storage', (evento) => {
    if (evento.key === CLAVE) funcion(cargarEntradas());
  });
}

/** Descarga un archivo agenda-copia-AAAA-MM-DD.json con todas las entradas. */
export function exportarJSON(entradas, hoy) {
  const datos = {
    version: VERSION,
    exportada: new Date().toISOString(),
    entradas,
  };
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `agenda-copia-${hoy}.json`;
  enlace.click();

  // Se libera la URL cuando el navegador ya ha empezado la descarga
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Lee un archivo JSON de copia de seguridad y devuelve sus entradas válidas.
 * Lanza un error con un mensaje legible si el archivo no sirve.
 */
export async function leerCopiaJSON(archivo) {
  let datos;
  try {
    datos = JSON.parse(await archivo.text());
  } catch {
    throw new Error('El archivo no es un JSON válido.');
  }
  if (!datos || !Array.isArray(datos.entradas)) {
    throw new Error('El archivo no parece una copia de esta agenda.');
  }
  return validarEntradas(datos.entradas);
}

/** Se queda solo con las entradas bien formadas y limpia los campos. */
function validarEntradas(lista) {
  if (!Array.isArray(lista)) return [];

  return lista
    .filter((e) =>
      e &&
      typeof e.id === 'string' &&
      TIPOS_VALIDOS.includes(e.tipo) &&
      typeof e.titulo === 'string' &&
      RE_FECHA.test(e.fecha))
    .map((e) => ({
      id: e.id,
      tipo: e.tipo,
      titulo: e.titulo.slice(0, 200),
      fecha: e.fecha,
      hora: RE_HORA.test(e.hora) ? e.hora : null,
      limite: RE_FECHA.test(e.limite) ? e.limite : null,
      texto: typeof e.texto === 'string' ? e.texto : '',
      hecha: e.hecha === true,
      // Entradas importadas (de Moodle): de dónde vienen y su id original
      origen: typeof e.origen === 'string' ? e.origen : null,
      uidExterno: typeof e.uidExterno === 'string' ? e.uidExterno : null,
      creada: typeof e.creada === 'string' ? e.creada : new Date().toISOString(),
      actualizada: typeof e.actualizada === 'string' ? e.actualizada : new Date().toISOString(),
    }));
}
