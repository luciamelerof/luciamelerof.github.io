// markdown.js — Markdown básico para las notas.
// Admite: **negrita**, *cursiva*, `código`, [enlace](https://...), listas con "- "
// y párrafos. Todo el texto se escapa ANTES de dar formato, así que nunca se
// puede colar HTML ni scripts (evita XSS).

const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escaparHTML(texto) {
  return texto.replace(/[&<>"']/g, (c) => ENTIDADES[c]);
}

/** Formato dentro de una línea (el texto ya viene escapado). */
function enLinea(texto) {
  // 1. Se apartan los trozos de código para que no se formateen por dentro
  const codigos = [];
  let t = texto.replace(/`([^`]+)`/g, (_, codigo) => {
    codigos.push(codigo);
    return `\u0000${codigos.length - 1}\u0000`;
  });

  // 2. Negrita, cursiva y enlaces (solo http/https: nada de javascript:)
  t = t
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
    );

  // 3. Se devuelven los trozos de código
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codigos[i]}</code>`);
}

/** Convierte el texto de una nota en HTML seguro. */
export function markdownAHTML(texto) {
  const lineas = escaparHTML(texto).split(/\r?\n/);
  const bloques = [];
  let parrafo = [];
  let lista = [];

  const cerrarParrafo = () => {
    if (parrafo.length) bloques.push(`<p>${parrafo.map(enLinea).join('<br>')}</p>`);
    parrafo = [];
  };
  const cerrarLista = () => {
    if (lista.length) bloques.push(`<ul>${lista.map((l) => `<li>${enLinea(l)}</li>`).join('')}</ul>`);
    lista = [];
  };

  for (const linea of lineas) {
    const elemento = linea.match(/^\s*[-*]\s+(.*)$/);
    if (elemento) {
      cerrarParrafo();
      lista.push(elemento[1]);
    } else if (linea.trim() === '') {
      cerrarParrafo();
      cerrarLista();
    } else {
      cerrarLista();
      parrafo.push(linea);
    }
  }
  cerrarParrafo();
  cerrarLista();

  return bloques.join('');
}
