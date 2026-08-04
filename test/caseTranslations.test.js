const fs = require("fs");
const path = require("path");

const CASES_DIR = path.join(__dirname, "..", "cases");
const DEFAULT_LANGUAGE = "es";

function loadByLanguage() {
  const byId = {};
  for (const file of fs.readdirSync(CASES_DIR).filter((f) => f.endsWith(".json"))) {
    const c = JSON.parse(fs.readFileSync(path.join(CASES_DIR, file), "utf8"));
    (byId[c.id] ||= {})[c.language] = c;
  }
  return byId;
}

/**
 * Esqueleto de un caso: todo lo que las traducciones NO pueden cambiar.
 *
 * La narrativa se traduce, pero los ids son contratos: los usan las sesiones
 * guardadas, la herramienta de revelar pistas y el frontend. Si una traducción
 * renombra un clueId, el caso deja de ser resoluble en ese idioma y el fallo
 * aparecería en producción, en mitad de una partida, sin ruido antes.
 */
function skeleton(c) {
  return {
    id: c.id,
    difficulty: c.difficulty,
    killerId: c.killerId,
    minKeyClues: c.winRequirements?.minKeyClues,
    suspects: c.suspects.map((s) => s.id).sort(),
    guilty: c.suspects.filter((s) => s.guilty).map((s) => s.id).sort(),
    clues: c.clues.map((x) => x.id).sort(),
    scenes: c.scenes.map((x) => x.id).sort(),
    objects: c.scenes.flatMap((s) => s.objects.map((o) => `${s.id}:${o.id}`)).sort(),
    reveals: c.scenes
      .flatMap((s) => s.objects.map((o) => `${s.id}:${o.id}->${o.revealsClueId || "none"}`))
      .sort(),
    knowsAbout: c.suspects
      .flatMap((s) => (s.knowsAbout || []).map((k) => `${s.id}:${k.clueId}`))
      .sort(),
    keyClues: [...c.solution.keyClues].sort(),
  };
}

describe("Paridad entre traducciones de un mismo caso", () => {
  const byId = loadByLanguage();
  const ids = Object.keys(byId);

  it("hay casos cargados", () => {
    expect(ids.length).toBeGreaterThan(0);
  });

  it.each(ids)("el caso '%s' existe en el idioma por defecto", (id) => {
    expect(byId[id][DEFAULT_LANGUAGE]).toBeDefined();
  });

  const pairs = ids.flatMap((id) =>
    Object.keys(byId[id])
      .filter((lang) => lang !== DEFAULT_LANGUAGE)
      .map((lang) => [id, lang]),
  );

  if (pairs.length > 0) {
    it.each(pairs)("'%s' en '%s' conserva el esqueleto del original", (id, lang) => {
      expect(skeleton(byId[id][lang])).toEqual(skeleton(byId[id][DEFAULT_LANGUAGE]));
    });

    it.each(pairs)("'%s' en '%s' tiene textos realmente traducidos", (id, lang) => {
      const translated = byId[id][lang];
      const original = byId[id][DEFAULT_LANGUAGE];
      expect(translated.language).toBe(lang);
      expect(translated.title).not.toBe(original.title);
      expect(translated.synopsis).not.toBe(original.synopsis);
      expect(translated.solution.summary).not.toBe(original.solution.summary);
    });
  }
});
