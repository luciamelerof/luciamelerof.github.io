// atajos.js — Atajos de teclado globales.
//   Ctrl+K (⌘K en Mac)  añadir rápido / buscar
//   ← →                 mes (o semana) anterior / siguiente
//   T                   ir a hoy
//   N                   nueva entrada
//
// No se activan mientras escribes en un campo ni con un diálogo abierto,
// y las flechas se ignoran dentro del calendario (allí mueven el día).

function escribiendo(elemento) {
  return elemento.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

export function iniciarAtajos({ abrirPaleta, anterior, siguiente, irAHoy, nueva }) {
  document.addEventListener('keydown', (evento) => {
    // Ctrl+K funciona siempre, salvo que ya haya un diálogo abierto
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') {
      evento.preventDefault();
      if (!document.querySelector('dialog[open]')) abrirPaleta();
      return;
    }

    // El resto: solo sin modificadores, sin diálogos y sin estar escribiendo
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (escribiendo(evento.target)) return;

    switch (evento.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        // Dentro del calendario las flechas ya mueven el día seleccionado
        if (evento.target.closest('[role="grid"]')) return;
        evento.preventDefault();
        if (evento.key === 'ArrowLeft') anterior();
        else siguiente();
        break;
      case 't':
      case 'T':
        evento.preventDefault();
        irAHoy();
        break;
      case 'n':
      case 'N':
        evento.preventDefault();
        nueva();
        break;
    }
  });
}
