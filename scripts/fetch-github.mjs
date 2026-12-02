// fetch-github.mjs — Lo ejecuta el GitHub Action (no el navegador).
// Consulta la API GraphQL de GitHub con el token guardado en los Secrets y genera:
//   data/repos.json           repos públicos, ordenados por último push
//   data/commits-AAAA.json    commits por día (hora de Madrid), uno por año
//   data/meta.json            fecha de actualización y años disponibles
// Solo reescribe los archivos cuyo contenido cambia, para no ensuciar el historial.
//
// Uso local (PowerShell):
//   $env:GH_STATS_TOKEN = "github_pat_..."; node scripts/fetch-github.mjs

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const TOKEN = process.env.GH_STATS_TOKEN;
const USUARIO = process.env.GH_USUARIO ?? 'luciamelerof';
const ZONA = 'Europe/Madrid';
const CARPETA = new URL('../data/', import.meta.url);
const API = 'https://api.github.com/graphql';

if (!TOKEN) {
  console.error('Falta la variable GH_STATS_TOKEN (el token de los Secrets).');
  process.exit(1);
}

// -----------------------------------------------------------------------------
// GraphQL
// -----------------------------------------------------------------------------

/** Lanza una consulta GraphQL. Reintenta hasta 3 veces si GitHub falla (5xx). */
async function graphql(query, variables = {}, intento = 1) {
  const respuesta = await fetch(API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': `${USUARIO}-agenda`,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (respuesta.status >= 500 && intento < 3) {
    await new Promise((r) => setTimeout(r, 2000 * intento));
    return graphql(query, variables, intento + 1);
  }
  if (!respuesta.ok) {
    throw new Error(`GitHub respondió ${respuesta.status}: ${await respuesta.text()}`);
  }

  const { data, errors } = await respuesta.json();
  if (errors?.length) throw new Error(errors.map((e) => e.message).join('\n'));
  return data;
}

const CAMPOS_REPO = `
  fragment CamposRepo on Repository {
    nameWithOwner
    name
    owner { login }
    description
    url
    pushedAt
    stargazerCount
    isFork
    isArchived
    isPrivate
    primaryLanguage { name color }
    defaultBranchRef { name }
  }`;

// -----------------------------------------------------------------------------
// 1. Usuario y repositorios
// -----------------------------------------------------------------------------

/** Datos del usuario y todos sus repos públicos (propios). */
async function obtenerUsuarioYRepos() {
  const query = `
    query ($login: String!, $cursor: String) {
      user(login: $login) {
        id
        createdAt
        repositories(first: 100, after: $cursor, privacy: PUBLIC,
                     ownerAffiliations: OWNER,
                     orderBy: { field: PUSHED_AT, direction: DESC }) {
          pageInfo { hasNextPage endCursor }
          nodes { ...CamposRepo }
        }
      }
    }
    ${CAMPOS_REPO}`;

  const repos = [];
  let cursor = null;
  let usuario;
  do {
    const { user } = await graphql(query, { login: USUARIO, cursor });
    if (!user) throw new Error(`No existe el usuario ${USUARIO}.`);
    usuario = { id: user.id, creado: user.createdAt };
    repos.push(...user.repositories.nodes);
    cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
  } while (cursor);

  return { usuario, repos };
}

/**
 * Repos públicos de OTRAS cuentas en los que has hecho commits
 * (por ejemplo, los de una organización de clase). GitHub solo deja
 * consultar las contribuciones de año en año.
 */
async function obtenerReposContribuidos(creado) {
  const query = `
    query ($login: String!, $desde: DateTime!, $hasta: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $desde, to: $hasta) {
          commitContributionsByRepository(maxRepositories: 100) {
            repository { ...CamposRepo }
          }
        }
      }
    }
    ${CAMPOS_REPO}`;

  const repos = [];
  const ahora = new Date();
  let desde = new Date(creado);
  while (desde < ahora) {
    const hasta = new Date(Math.min(ahora, new Date(desde).setFullYear(desde.getFullYear() + 1)));
    const { user } = await graphql(query, {
      login: USUARIO,
      desde: desde.toISOString(),
      hasta: hasta.toISOString(),
    });
    for (const { repository } of user.contributionsCollection.commitContributionsByRepository) {
      if (repository && !repository.isPrivate) repos.push(repository);
    }
    desde = hasta;
  }
  return repos;
}

// -----------------------------------------------------------------------------
// 2. Commits de cada repo
// -----------------------------------------------------------------------------

/** Commits tuyos en la rama principal de un repo (todas las páginas). */
async function obtenerCommits(repo, usuario) {
  if (!repo.defaultBranchRef) return []; // repo vacío

  const query = `
    query ($owner: String!, $name: String!, $autor: ID!, $desde: GitTimestamp, $cursor: String) {
      repository(owner: $owner, name: $name) {
        defaultBranchRef {
          target {
            ... on Commit {
              history(first: 100, after: $cursor, author: { id: $autor }, since: $desde) {
                pageInfo { hasNextPage endCursor }
                nodes { oid messageHeadline authoredDate url }
              }
            }
          }
        }
      }
    }`;

  const commits = [];
  let cursor = null;
  do {
    const { repository } = await graphql(query, {
      owner: repo.owner.login,
      name: repo.name,
      autor: usuario.id,
      desde: usuario.creado,
      cursor,
    });
    const historial = repository?.defaultBranchRef?.target?.history;
    if (!historial) break;
    commits.push(...historial.nodes);
    cursor = historial.pageInfo.hasNextPage ? historial.pageInfo.endCursor : null;
  } while (cursor);

  return commits;
}

// -----------------------------------------------------------------------------
// 3. Formato de salida
// -----------------------------------------------------------------------------

// 'en-CA' da AAAA-MM-DD; con hourCycle h23 la hora va de 00 a 23
const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtHora = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Nombre corto del repo: 'agenda' si es tuyo, 'clase/agenda' si es de otra cuenta. */
function nombreRepo(repo) {
  return repo.owner.login.toLowerCase() === USUARIO.toLowerCase() ? repo.name : repo.nameWithOwner;
}

function formatoRepo(repo) {
  return {
    nombre: nombreRepo(repo),
    descripcion: repo.description ?? '',
    url: repo.url,
    lenguaje: repo.primaryLanguage?.name ?? null,
    colorLenguaje: repo.primaryLanguage?.color ?? null,
    ultimoPush: repo.pushedAt,
    estrellas: repo.stargazerCount,
    fork: repo.isFork,
    archivado: repo.isArchived,
    propio: repo.owner.login.toLowerCase() === USUARIO.toLowerCase(),
  };
}

/** { 2026: { '2026-12-02': [commit, ...] }, ... } con días y commits ordenados. */
function agruparPorAnioYDia(commitsConRepo) {
  const anios = {};
  for (const { commit, repo } of commitsConRepo) {
    const fecha = new Date(commit.authoredDate);
    const dia = fmtDia.format(fecha);
    const anio = dia.slice(0, 4);

    anios[anio] ??= {};
    anios[anio][dia] ??= [];
    anios[anio][dia].push({
      repo: nombreRepo(repo),
      sha: commit.oid.slice(0, 7),
      mensaje: commit.messageHeadline,
      hora: fmtHora.format(fecha),
      url: commit.url,
    });
  }

  // Orden estable: días ascendentes y commits por hora (así el diff de git es limpio)
  for (const anio of Object.keys(anios)) {
    const ordenado = {};
    for (const dia of Object.keys(anios[anio]).sort()) {
      ordenado[dia] = anios[anio][dia].sort((a, b) => a.hora.localeCompare(b.hora) || a.sha.localeCompare(b.sha));
    }
    anios[anio] = ordenado;
  }
  return anios;
}

/** Escribe el archivo solo si su contenido cambia. Devuelve true si lo escribió. */
async function escribirSiCambia(nombre, datos) {
  const url = new URL(nombre, CARPETA);
  const texto = `${JSON.stringify(datos, null, 2)}\n`;
  const anterior = await readFile(url, 'utf8').catch(() => null);
  if (anterior === texto) return false;
  await writeFile(url, texto);
  console.log(`  escrito ${nombre}`);
  return true;
}

// -----------------------------------------------------------------------------
// Programa principal
// -----------------------------------------------------------------------------

console.log(`Consultando GitHub para ${USUARIO}...`);

const { usuario, repos: propios } = await obtenerUsuarioYRepos();
const contribuidos = await obtenerReposContribuidos(usuario.creado);

// Se juntan los repos sin repetir
const todos = new Map();
for (const repo of [...propios, ...contribuidos]) todos.set(repo.nameWithOwner, repo);
console.log(`  ${propios.length} repos propios, ${todos.size - propios.length} de otras cuentas`);

// Commits de todos los repos, sin repetir (un mismo commit puede estar en un fork)
const vistos = new Set();
const commitsConRepo = [];
for (const repo of todos.values()) {
  for (const commit of await obtenerCommits(repo, usuario)) {
    if (vistos.has(commit.oid)) continue;
    vistos.add(commit.oid);
    commitsConRepo.push({ commit, repo });
  }
}
console.log(`  ${commitsConRepo.length} commits en total`);

// Salida
await mkdir(CARPETA, { recursive: true });
const porAnio = agruparPorAnioYDia(commitsConRepo);

let hayCambios = false;
const reposOrdenados = [...todos.values()]
  .sort((a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? ''))
  .map(formatoRepo);
hayCambios = (await escribirSiCambia('repos.json', reposOrdenados)) || hayCambios;

for (const [anio, dias] of Object.entries(porAnio)) {
  hayCambios = (await escribirSiCambia(`commits-${anio}.json`, { anio: Number(anio), dias })) || hayCambios;
}

// meta.json solo se toca si algo ha cambiado (o si aún no existe)
const metaExiste = await readFile(new URL('meta.json', CARPETA)).then(() => true, () => false);
if (hayCambios || !metaExiste) {
  await escribirSiCambia('meta.json', {
    usuario: USUARIO,
    actualizado: new Date().toISOString(),
    zona: ZONA,
    anios: Object.keys(porAnio).map(Number).sort(),
    totalCommits: commitsConRepo.length,
    totalRepos: todos.size,
  });
}

console.log(hayCambios ? 'Datos actualizados.' : 'Sin cambios.');
