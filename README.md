# luciamelerof.github.io

Agenda personal en forma de calendario: commits diarios de GitHub en heatmap, mis repositorios, tareas, notas, exámenes y entregas. HTML, CSS y JS vanilla, sin frameworks.

Web: https://luciamelerof.github.io

## Qué hace

- **Calendario** con vista de mes y de semana, navegación por teclado y botón Hoy.
- **Commits por día** de todos mis repos públicos, en heatmap. El panel de cada día muestra mensaje, repo y enlace a cada commit.
- **Repositorios** ordenados por último push.
- **Entradas propias**: tareas (con fecha límite opcional), notas en Markdown, exámenes y entregas. Se crean, editan, borran y arrastran entre días.
- **Urgencia**: las entradas se marcan según lo cerca que esté su plazo. El panel "Próximos" tiene una regla de 14 días.
- **Racha de commits**, la actual y la máxima.
- **Ctrl+K**: añadir en lenguaje natural ("examen BD viernes 10:00") y buscar.
- **Atajos**: `←` `→` cambian de mes, `T` va a hoy, `N` abre una nueva entrada.
- **Festivos** nacionales, de Andalucía y de Granada.
- **Exportar a .ics** (Google Calendar) e **importar de Moodle**.
- **Copia de seguridad** en JSON.
- **PWA** instalable que funciona sin conexión.
- **Modo claro y oscuro**.

## Cómo funciona

El navegador **nunca** usa tokens. Un GitHub Action (`.github/workflows/stats.yml`) se ejecuta cada 6 horas. Usa un token guardado en los *Secrets*, consulta la API GraphQL de GitHub y genera `data/*.json`. La web solo lee esos archivos. Las entradas propias se guardan en el `localStorage` del navegador.

```
index.html               página única
manifest.webmanifest     datos de la app instalable
sw.js                    service worker (offline)
css/                     variables, base, layout, componentes
js/                      un módulo por responsabilidad (main.js los conecta)
data/                    JSON generados por el Action + festivos.json
scripts/fetch-github.mjs script que ejecuta el Action
assets/                  fuentes, iconos (Lucide) e iconos de la app
```

## Desarrollo en local

Abre la carpeta en VS Code y usa **Live Server** (clic derecho en `index.html` → *Open with Live Server*). Abrir el archivo con doble clic no funciona, porque los módulos ES necesitan un servidor.

## Mantenimiento

| Cuándo | Qué hacer |
|---|---|
| Cada año (otoño) | Añadir a `data/festivos.json` los festivos del año siguiente (BOJA y fiestas locales de Granada). |
| Cuando caduque el token | Crear uno nuevo (fine-grained, solo repos públicos en lectura) y sustituir el secret `GH_STATS_TOKEN`. |
| Al añadir o quitar archivos JS/CSS | Actualizar la lista `ARCHIVOS_BASE` de `sw.js` y subir `VERSION`. |
| Antes de trabajar en el repo | **Sync Changes**, para bajar los commits de datos del Action. |

## Créditos

Fuentes: Fraunces, Instrument Sans e IBM Plex Mono (SIL OFL). Iconos: Lucide (ISC). Las licencias están en `assets/`.
