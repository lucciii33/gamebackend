const fs = require("fs");
const path = require("path");
const { assertValidCase } = require("./validateCase");

const CASES_DIR = __dirname;

/** Idioma en el que existe SIEMPRE todo caso; sirve de fallback. */
const DEFAULT_LANGUAGE = "es";

/**
 * Carga los casos agrupados por idioma: { es: {id: caso}, en: {id: caso} }.
 *
 * El mismo caso vive en varios archivos (villa-rossi.es.json, villa-rossi.en.json)
 * compartiendo `id` y cambiando `language`. Antes se indexaba solo por `id`, así
 * que la segunda traducción machacaba a la primera en silencio.
 */
function loadCases() {
  const files = fs.readdirSync(CASES_DIR).filter((f) => f.endsWith(".json"));
  const byLanguage = {};
  for (const file of files) {
    const raw = fs.readFileSync(path.join(CASES_DIR, file), "utf8");
    const parsed = JSON.parse(raw);
    // Garantía de solvencia: un caso injusto/incoherente NO arranca el server.
    assertValidCase(parsed);
    const language = parsed.language || DEFAULT_LANGUAGE;
    const bucket = (byLanguage[language] ||= {});
    if (bucket[parsed.id]) {
      throw new Error(
        `Caso duplicado: "${parsed.id}" ya existe en idioma "${language}" (archivo ${file})`,
      );
    }
    bucket[parsed.id] = parsed;
  }
  if (!byLanguage[DEFAULT_LANGUAGE]) {
    throw new Error(`No hay ningún caso en el idioma por defecto "${DEFAULT_LANGUAGE}"`);
  }
  return byLanguage;
}

const casesByLanguage = loadCases();

/** Acepta "en", "EN", "en-US"... y cae al idioma por defecto si no lo tenemos. */
function normalizeLanguage(language) {
  const code = String(language || "")
    .toLowerCase()
    .slice(0, 2);
  return casesByLanguage[code] ? code : DEFAULT_LANGUAGE;
}

/** Idiomas realmente disponibles, para que el cliente pinte su selector. */
function availableLanguages() {
  return Object.keys(casesByLanguage);
}

/**
 * Devuelve el caso en el idioma pedido. Si ese caso concreto aún no está
 * traducido, cae a la versión por defecto en vez de romper la partida.
 */
function getCase(id, language) {
  const lang = normalizeLanguage(language);
  return casesByLanguage[lang]?.[id] || casesByLanguage[DEFAULT_LANGUAGE]?.[id] || null;
}

function listCases(language) {
  const lang = normalizeLanguage(language);
  // El catálogo lo marcan los ids del idioma por defecto: un caso todavía sin
  // traducir sigue apareciendo (en español) en vez de desaparecer de la lista.
  return Object.keys(casesByLanguage[DEFAULT_LANGUAGE]).map((id) => {
    const c = getCase(id, lang);
    return {
      id: c.id,
      title: c.title,
      language: c.language,
      difficulty: c.difficulty,
      synopsis: c.synopsis,
      setting: c.setting,
      victim: { name: c.victim.name, occupation: c.victim.occupation },
      suspectsCount: c.suspects.length,
    };
  });
}

function getPublicCaseView(id, language) {
  const c = getCase(id, language);
  if (!c) return null;
  return {
    id: c.id,
    title: c.title,
    language: c.language,
    difficulty: c.difficulty,
    synopsis: c.synopsis,
    setting: c.setting,
    victim: c.victim,
    suspects: c.suspects.map((s) => ({
      id: s.id,
      name: s.name,
      displayRole: s.displayRole,
      age: s.age,
      shortBio: s.shortBio,
      publicAlibi: s.publicAlibi,
    })),
    scenes: c.scenes.map((sc) => ({
      id: sc.id,
      name: sc.name,
      shortDescription: sc.shortDescription,
    })),
  };
}

module.exports = {
  listCases,
  getCase,
  getPublicCaseView,
  availableLanguages,
  normalizeLanguage,
  DEFAULT_LANGUAGE,
};
