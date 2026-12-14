/* =====================================================================
   PORTET · scripts/garde-noel.mjs — Noël 2026 tient sa parole.

   Lancée par `npm run build`, après les autres gardes. Tant que NOEL_FIN
   (src/noel.mjs) n'est pas passé, elle fait tomber le build si :
     · la date de fin est recopiée ailleurs que dans src/noel.mjs — seule
       exception, api/chat.js, qui doit porter EXACTEMENT la même (la
       fonction Vercel n'importe rien, comme pour le Trophy) ;
     · un lien vers la boutique part sans utm_campaign=noel-2026 (HTML servi
       hors JSON-LD, et les liens des données éditables) ;
     · « Noel » sans tréma apparaît dans le texte visible ;
     · un ancien prix de promotion du réseau revient (89 €, 29 €, 259 €) ;
     · une page n'a pas sa bande, ou une paire de billets d'or n'a pas son
       billet de Noël devant elle (l'ordre des pièges) ;
     · le texte mobile de la bande dépasse 70 caractères, compte compris ;
     · le JSON-LD de la page qui définit #localbusiness ne porte pas 149.00
       et 99.00 jusqu'à NOEL_FIN ;
     · /offre-noel et /noel ne sont pas des 302 vers la page de Noël balisée.
   Après NOEL_FIN, elle vérifie l'inverse : plus rien de Noël dans les pages.

       node scripts/garde-noel.mjs
   ===================================================================== */
import { readdir, readFile } from "node:fs/promises";
import { join, extname, relative, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const { NOEL_FIN, offreNoel, OFFRES_NOEL } = await import(pathToFileURL(join(ROOT, "src", "noel.mjs")).href);

async function fichiers(dir, ext, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await fichiers(p, ext, out);
    else if (ext.includes(extname(e.name))) out.push(p);
  }
  return out;
}
const visible = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, " ")
    .replace(/<span class="sr-only">[^<]*<\/span>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ");

const fautes = [];
/* le vestiaire (/admin/, admin.html) est un outil d'équipe, pas une page du site */
const pages = (await fichiers(DIST, [".html"])).filter((f) => !/^admin(?:[\\/]|\.html$)/.test(relative(DIST, f)));

if (!offreNoel()) {
  for (const f of pages) {
    const h = await readFile(f, "utf8");
    if (/data-noel-seul|bn-bande|Offres de Noël/.test(h)) fautes.push(`${relative(DIST, f)} : Noël publié après ${NOEL_FIN}`);
  }
} else {
  /* 1. une seule date (git grep sort en 1 quand rien ne correspond) */
  let liste = "";
  try {
    liste = execFileSync("git", ["grep", "--untracked", "-l", "-F", NOEL_FIN.slice(0, 19), "--", ".", ":!dist", ":!*.md", ":!node_modules"], { cwd: ROOT, encoding: "utf8" });
  } catch (e) { if (e.status !== 1) throw e; }
  for (const f of liste.split("\n").filter(Boolean)) {
    if (f === "src/noel.mjs") continue;
    if (f === "api/chat.js") {
      const api = await readFile(join(ROOT, f), "utf8");
      if (!api.includes(`const NOEL_FIN = "${NOEL_FIN}";`)) fautes.push(`api/chat.js : sa NOEL_FIN diffère de src/noel.mjs`);
      continue;
    }
    fautes.push(`${f} : NOEL_FIN recopiée (elle ne vit que dans src/noel.mjs)`);
  }

  /* 2. chaque page servie */
  for (const f of pages) {
    const h = await readFile(f, "utf8");
    const route = "/" + relative(DIST, f).replace(/\\/g, "/").replace(/index\.html$/, "");
    const sansLd = h.replace(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/g, "");
    for (const m of sansLd.matchAll(/href="(https:\/\/boutique\.boxingcenter\.fr[^"]*)"/g)) {
      if (!m[1].includes("utm_campaign=noel-2026")) fautes.push(`${route} : lien boutique sans campagne de Noël — ${m[1]}`);
    }
    const txt = visible(h);
    if (/\bNoel\b/i.test(txt)) fautes.push(`${route} : « Noel » sans tréma dans le texte visible`);
    if (/\b(?:89|29|259)\s?(?:€|euros?\b)/.test(txt)) fautes.push(`${route} : ancien prix de promotion`);
    if (route === "/404.html") continue; /* la page introuvable n'est pas construite par Vite */
    if ((h.match(/class="bn-bande"/g) || []).length !== 1) fautes.push(`${route} : bande de Noël absente ou doublée`);
    const court = h.match(/<span class="bn-bande__court">([\s\S]*?)<\/span><span class="bn-bande__j"/);
    if (court && visible(court[1]).replace(/\s+/g, " ").trim().length + " · dernier jour".length > 70) fautes.push(`${route} : bande mobile trop longue`);
    /* l'ordre des pièges : chaque paire de billets d'or a son billet de Noël devant elle */
    const paires = (h.match(/class="billets[ "]/g) || []).length;
    const noels = (h.match(/class="billet billet--noel/g) || []).length;
    if (noels < paires) fautes.push(`${route} : ${paires} paire(s) de billets d'or pour ${noels} billet(s) de Noël`);
    for (const m of h.matchAll(/<div class="billets[ "]/g)) {
      const avant = h.slice(Math.max(0, m.index - 2500), m.index);
      if (!/billet--noel/.test(avant)) fautes.push(`${route} : une paire de billets d'or sans billet de Noël juste avant`);
    }
    /* les offres de Noël sont exigées là où la page DÉFINIT la salle */
    const ID = "https://boxing-center-portet.fr/#localbusiness";
    const definit = [...h.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].some((m) => {
      let trouve = false;
      const marcher = (n) => {
        if (trouve || !n || typeof n !== "object") return;
        if (Array.isArray(n)) { n.forEach(marcher); return; }
        if (n["@id"] === ID && n["@type"]) { trouve = true; return; }
        Object.values(n).forEach(marcher);
      };
      try { marcher(JSON.parse(m[1])); } catch { /* un bloc illisible est le travail d'un autre garde */ }
      return trouve;
    });
    if (definit) {
      for (const o of OFFRES_NOEL) {
        if (!h.includes(`"price":"${o.prix}.00"`)) fautes.push(`${route} : JSON-LD de Noël sans ${o.prix}.00`);
      }
      if (!h.includes(`"validThrough":"${NOEL_FIN}"`)) fautes.push(`${route} : JSON-LD de Noël sans validThrough`);
    }
  }
  if (!pages.some((f) => relative(DIST, f) === "index.html")) fautes.push("dist/index.html introuvable");
  else {
    const accueil = await readFile(join(DIST, "index.html"), "utf8");
    const cta = accueil.match(/<div class="hero__cta"[\s\S]*?<\/div>\s*<\/div>/);
    if (!cta || !/billet--noel/.test(cta[0])) fautes.push("/ : le héros n'a pas son billet de Noël");
  }

  /* 3. les liens des données éditables (peints aussi par le navigateur) */
  const marcher = (v, chemin, out) => {
    if (typeof v === "string") { if (v.startsWith("https://boutique.boxingcenter.fr") && !v.includes("utm_campaign=noel-2026")) out.push(`${chemin} : ${v}`); }
    else if (Array.isArray(v)) v.forEach((x, i) => marcher(x, `${chemin}[${i}]`, out));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) marcher(x, `${chemin}.${k}`, out);
  };
  for (const fichier of ["content.json", "materiel-retrait.json"]) {
    const out = [];
    marcher(JSON.parse(await readFile(join(ROOT, "src", fichier), "utf8")), fichier, out);
    for (const o of out) fautes.push(`lien sans campagne de Noël — ${o}`);
  }

  /* 4. les redirections */
  const vercel = JSON.parse(await readFile(join(ROOT, "vercel.json"), "utf8"));
  const cible = "https://boutique.boxingcenter.fr/offre-noel?utm_source=boxing-center-portet.fr&utm_medium=redirect&utm_campaign=noel-2026";
  for (const s of ["/offre-noel", "/offre-noel/", "/noel", "/noel/"]) {
    const r = (vercel.redirects || []).find((x) => x.source === s);
    if (!r || r.destination !== cible || r.statusCode !== 302) fautes.push(`vercel.json : ${s} doit être une 302 vers la page de Noël balisée`);
  }
}

if (fautes.length) {
  console.error("[noel] rien ne part en ligne :\n  " + fautes.join("\n  "));
  process.exit(1);
}
console.log(offreNoel()
  ? `[noel] ${pages.length} pages relues : bande partout, un billet de Noël devant chaque paire, liens balisés noel-2026, JSON-LD 149.00 / 99.00 jusqu'au ${NOEL_FIN}`
  : `[noel] ${pages.length} pages relues : plus rien de Noël après ${NOEL_FIN}`);
