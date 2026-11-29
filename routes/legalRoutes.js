const fs = require("fs");
const path = require("path");
const express = require("express");
const router = express.Router();
const { normalizeLanguage } = require("../cases");

/**
 * Documentos legales servidos como HTML público.
 *
 * Vive en el backend y no como pantalla de la app porque App Store Connect
 * pide una "Privacy Policy URL": el revisor de Apple y cualquiera que mire la
 * ficha de la tienda tienen que poder leerla sin instalar nada. La app enlaza
 * a esta misma URL, así que el texto existe en un solo sitio.
 */

const APP_NAME = process.env.APP_NAME || "Detective";
// Apple exige un contacto real y atendido en la política de privacidad.
const CONTACT_EMAIL = process.env.PRIVACY_CONTACT_EMAIL || "angelomaiele@gmail.com";
// Fecha de la última revisión del texto. Súbela cuando cambies los HTML.
const LAST_UPDATED = { es: "9 de agosto de 2026", en: "August 9, 2026" };

/**
 * Los HTML se leen del disco una sola vez al arrancar: son estáticos y así una
 * ráfaga de peticiones no se traduce en una ráfaga de lecturas de fichero.
 */
function loadPolicies() {
  const dir = path.join(__dirname, "..", "legal");
  const rendered = {};
  for (const lang of ["es", "en"]) {
    const raw = fs.readFileSync(path.join(dir, `privacy.${lang}.html`), "utf8");
    rendered[lang] = raw
      .replaceAll("{{APP_NAME}}", APP_NAME)
      .replaceAll("{{CONTACT}}", CONTACT_EMAIL)
      .replaceAll("{{UPDATED}}", LAST_UPDATED[lang]);
  }
  return rendered;
}

const policies = loadPolicies();

router.get("/privacy", (req, res) => {
  const lang = normalizeLanguage(req.query.lang || req.headers["accept-language"]);
  // helmet pone por defecto `style-src 'self' https:`, que tumba el <style>
  // en línea de estas páginas. Se relaja solo aquí, y solo para estilos.
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
  );
  res.type("html").send(policies[lang] || policies.es);
});

module.exports = router;
