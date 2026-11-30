/**
 * Le sitemap d'images, reconstruit depuis le contenu éditable.
 *
 * Pourquoi ce script existe : les photos du site vivent en fonds CSS et en
 * grilles rendues par JavaScript. Google Images n'indexe QUE ce qu'il voit —
 * une image de fond ne rapporte aucun jus. Le sitemap d'images est le seul
 * moyen officiel de déclarer ces photos, avec leur titre et leur légende.
 * Portet n'en déclarait que 4 alors qu'il en a plus de soixante.
 *
 * Lancé avant chaque build (npm run build) : le jour où le patron ajoute une
 * photo au vestiaire, elle entre dans le sitemap toute seule.
 *
 * LE `lastmod`, DATÉ POUR DE VRAI (12/10). Le 13/09, la date du build avait
 * été retirée : elle changeait tous les jours sur les trente pages, une
 * fraîcheur simulée que Google apprend à ignorer. Le plan du site n'avait
 * depuis plus aucune date. Il en porte une de nouveau, mais vraie :
 *   · `node scripts/sitemap-images.mjs --dater` tourne APRÈS le build. Il prend
 *     l'empreinte du <main> de chaque page servie (scripts/empreinte-page.mjs)
 *     et la compare à celle de scripts/sitemap-etat.json ;
 *   · empreinte identique → la date d'avant est gardée : reconstruire n'est
 *     pas modifier ; empreinte différente → la page a changé, elle prend la
 *     date du jour, et l'état retient la nouvelle empreinte ;
 *   · l'état est versionné avec le dépôt : c'est lui qui porte la mémoire des
 *     dates, pas l'horloge de la machine de build. Ses premières dates (12/10)
 *     viennent de l'historique git de chaque page, pas du jour du relevé.
 * Sans --dater (avant le build), le script écrit les dates déjà connues.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pagesDisciplines } from "./disciplines-lib.mjs";
import { empreintePage, jourParis } from "./empreinte-page.mjs";

const DATER = process.argv.includes("--dater");

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://boxing-center-portet.fr";
const C = JSON.parse(readFileSync(join(ROOT, "src/content.json"), "utf8"));

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Une image déclarée : l'URL absolue, un titre court, une légende qui situe. */
const img = (src, titre, legende) =>
  `    <image:image>\n      <image:loc>${SITE}${esc(src)}</image:loc>\n` +
  `      <image:title>${esc(titre)}</image:title>\n` +
  (legende ? `      <image:caption>${esc(legende)}</image:caption>\n` : "") +
  `    </image:image>`;

const LIEU = "Boxing Center Portet-sur-Garonne, Toulouse sud";
/* écrit par generate-conseils.mjs, qui tourne avant ce script */
let CONSEILS = [];
try { CONSEILS = JSON.parse(readFileSync(new URL("../src/conseils-liens.json", import.meta.url), "utf8")); } catch { CONSEILS = []; }

// Les disciplines illustrées (page d'accueil + page activités)
const disciplines = (C.disciplines || [])
  .filter((d) => d.img)
  .map((d) => img(d.img, `${d.name} — ${LIEU}`, `${d.name} : ${String(d.desc || "").slice(0, 150)}`));

// L'équipe : les cartes officielles de la saison
const equipe = (C.team || [])
  .filter((m) => m.img)
  .map((m) => img(m.img, `${m.name} — ${m.role || "coach"} au ${LIEU}`, `${String(m.desc || "").slice(0, 150)}`));

// La galerie : chaque photo porte déjà sa légende dans le backoffice
const galerie = (C.gallery || [])
  .filter((g) => g.src)
  .map((g) => img(g.src, `${g.label} — ${LIEU}`, `${g.label}, photographié au Boxing Center Portet, 61 route d'Espagne.`));

/** Vidéo sur une page de lecture (controls). Les fonds muted/loop de l’accueil ne sont PAS des watch pages. */
const vid = (file, poster, name, description, seconds, uploadDate, playerPath) => {
  if (!existsSync(join(ROOT, "public", "media", file))) return "";
  return [
    "    <video:video>",
    `      <video:thumbnail_loc>${SITE}${esc(poster)}</video:thumbnail_loc>`,
    `      <video:title>${esc(name.slice(0, 100))}</video:title>`,
    `      <video:description>${esc(description.slice(0, 2048))}</video:description>`,
    `      <video:content_loc>${SITE}/media/${esc(file)}</video:content_loc>`,
    `      <video:player_loc>${SITE}${esc(playerPath)}</video:player_loc>`,
    `      <video:duration>${Math.max(1, Math.round(seconds))}</video:duration>`,
    `      <video:publication_date>${uploadDate}</video:publication_date>`,
    "      <video:family_friendly>yes</video:family_friendly>",
    "      <video:live>no</video:live>",
    "    </video:video>",
  ].join("\n");
};

const PAGES = [
  { url: "/", freq: "weekly", prio: "1.0", images: [
      img("/og.jpg", "Salle Boxing Center Portet-sur-Garonne", "Espace cross-training du Boxing Center Portet : cages, rameurs et mur rouge."),
      img("/img/gym-04.jpg", `Préparation physique | Boxing Center Portet`, "L’espace de préparation physique du Boxing Center Portet, 61 route d’Espagne."),
      img("/img/gym-21.jpg", `Le ring de boxe anglaise | ${LIEU}`, "Le ring de boxe anglaise du Boxing Center Portet, 600 m² dédiés aux sports de combat."),
      ...disciplines.slice(0, 4)] },
  { url: "/premiere-seance/", freq: "monthly", prio: "0.9", images: [
      img("/img/gym-01.jpg", `L'entrée du club — ${LIEU}`, "Ce que tu vois en poussant la porte du Boxing Center Portet.")] },
  { url: "/activites/", freq: "monthly", prio: "0.9", images: disciplines },
  // Une page par discipline, avec sa photo et ses deux photos du club.
  ...pagesDisciplines().map((p) => ({ url: `/activites/${p.slug}/`, freq: "monthly", prio: "0.8", images: [
      img(p.photo.src, `${p.nom} — ${LIEU}`, p.photo.alt),
      ...p.photos.map((ph) => img(ph.src, `${ph.legende} — ${LIEU}`, ph.alt))] })),
  // Une page par coach, avec son portrait et ses photos.
  ...Object.values(JSON.parse(readFileSync(join(ROOT, "src", "coachs.json"), "utf8")).pages).map((p) => ({ url: `/coachs/${p.slug}/`, freq: "monthly", prio: "0.7", images: [
      img(p.photo.src, `${p.nom} — ${LIEU}`, p.photo.alt),
      ...(p.photos || []).map((ph) => img(ph.src, `${ph.legende} — ${LIEU}`, ph.alt))] })),
  { url: "/salles/", freq: "monthly", prio: "0.8", images: [
      img("/img/gym-21.jpg", `Le ring — ${LIEU}`, "La salle de boxe anglaise et son ring."),
      img("/img/gym-24.jpg", `La cage MMA — ${LIEU}`, "L'espace combat et sa cage de MMA."),
      img("/img/gym-03.jpg", `Les sacs de frappe — ${LIEU}`, "Les 24 sacs de frappe du Boxing Center Portet.")],
    videos: [
      vid(
        "clip-exterior.mp4",
        "/img/gym-01.jpg",
        "Visite du Boxing Center Portet — 61 route d’Espagne",
        "Visite vidéo de la salle phare Boxing Center à Portet-sur-Garonne (31120) : 600 m², ring de boxe anglaise et cage MMA, à 10 minutes de Toulouse sud.",
        16,
        "2026-08-07",
        "/salles/#watch"
      ),
    ].filter(Boolean) },
  // La page du club pour « club de boxe portet » : son histoire, et des liens vers tout le site.
  { url: "/club-de-boxe-portet/", freq: "monthly", prio: "0.8", images: [
      img("/img/gym-21.jpg", `Le ring du club — ${LIEU}`, "Le ring de boxe anglaise du Boxing Center Portet, 600 m² dédiés aux sports de combat.")] },
  // Les conseils du club : l'index et chaque article, avec sa photo.
  { url: "/conseils/", freq: "monthly", prio: "0.7", images: [] },
  ...CONSEILS.map((a) => ({ url: `/conseils/${a.slug}/`, freq: "monthly", prio: "0.7", images: [img(a.photo.src, a.titre, a.photo.alt)] })),
  { url: "/coachs/", freq: "monthly", prio: "0.8", images: equipe },
  { url: "/boxeurs/", freq: "monthly", prio: "0.7", images: [
      img("/img/team/podium-ffboxe.jpg", `Champions de France — la Team Tapia du ${LIEU}`, "Les boxeurs formés au Boxing Center Portet sur le podium."),
      img("/img/team/walkout-gala.jpg", `Soir de gala — ${LIEU}`, "Le walk-out d'un boxeur de la Team Tapia.")] },
  { url: "/galerie/", freq: "weekly", prio: "0.8", images: galerie },
  { url: "/plannings/", freq: "weekly", prio: "0.8", images: [] },
  { url: "/tarifs/", freq: "monthly", prio: "0.9", images: [] },
  { url: "/partenaires/", freq: "monthly", prio: "0.6", images: [
      img("/img/partners/merci-a-nos-partenaires.webp", "Merci à nos partenaires — affiche du Boxing Center", "Karting 2 Muret, Agest, Tutti Pizza, ISP Nettoyage, Hôtel L’Hotan et O2 sur l’affiche publiée par le club."),
      img("/img/partners/partenaire-karting-2-muret.webp", "Karting 2 Muret — partenaire du club", "Karting 2 Muret, dont le logo est peint sur la toile du ring."),
      img("/img/partners/partenaire-agest.webp", "Agest — partenaire du club", "Agest, camping-cars, vans et fourgons à Muret."),
      img("/img/partners/partenaire-tutti-pizza.webp", "Tutti Pizza — partenaire du club", "Tutti Pizza, pizzeria à Villemur-sur-Tarn."),
      img("/img/partners/partenaire-isp-nettoyage.webp", "ISP Nettoyage — partenaire du club", "ISP Nettoyage, entreprise de nettoyage à Toulouse."),
      img("/img/partners/partenaire-hotel-lhotan.webp", "Hôtel L’Hotan — partenaire du club", "Hôtel L’Hotan, hôtel-restaurant trois étoiles à Portet-sur-Garonne."),
      img("/img/partners/partenaire-o2.webp", "O2 Services à la personne — partenaire du club", "L’agence O2 de Portet-sur-Garonne."),
      img("/img/partners/partenaire-kfc.webp", "KFC — partenaire du club", "KFC, sur les tenues des boxeurs du club.")] },
  { url: "/contact/", freq: "monthly", prio: "0.7", images: [] },
  // En production, une page de contenu se range dans Google (Eddy, 19/09). Ces deux
  // pages étaient indexables mais absentes d'ici : le build effaçait l'ajout fait à la
  // main dans public/sitemap.xml, qui est un fichier GÉNÉRÉ. La source, c'est ici.
  { url: "/about/", freq: "yearly", prio: "0.3", images: [] },
  { url: "/privacy/", freq: "yearly", prio: "0.3", images: [] },
];

/* Les dates : celles de l'état, recalculées sur le HTML servi quand --dater. */
const ETAT = join(ROOT, "scripts", "sitemap-etat.json");
const DIST = join(ROOT, "dist");
const etat = existsSync(ETAT) ? JSON.parse(readFileSync(ETAT, "utf8")) : {};
const neuf = {};
let bouges = 0;
const aujourdhui = jourParis();
if (DATER) {
  for (const p of PAGES) {
    const f = join(DIST, p.url, "index.html");
    if (!existsSync(f)) { console.error(`[sitemap] ${p.url} est dans le plan du site mais pas dans dist/`); process.exit(1); }
    const empreinte = empreintePage(readFileSync(f, "utf8"));
    const ancien = etat[p.url];
    const change = !ancien || ancien.empreinte !== empreinte;
    if (change) bouges++;
    neuf[p.url] = { empreinte, lastmod: change ? aujourdhui : ancien.lastmod };
  }
}
const dateDe = (url) => (DATER ? neuf[url] : etat[url])?.lastmod;

const xml =
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n` +
  `        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"\n` +
  `        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">\n` +
  PAGES.map((p) => {
    if (!p.url) throw new Error("[sitemap] entrée sans url");
    const lastmod = dateDe(p.url);
    return (
    `  <url>\n    <loc>${SITE}${p.url}</loc>\n` +
    (lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : "") +
    `    <changefreq>${p.freq}</changefreq>\n    <priority>${p.prio}</priority>\n` +
    (p.images.length ? p.images.join("\n") + "\n" : "") +
    ((p.videos || []).length ? p.videos.join("\n") + "\n" : "") +
    `  </url>`
    );
  }).join("\n") +
  `\n</urlset>\n`;

writeFileSync(join(ROOT, "public/sitemap.xml"), xml, "utf8");
const total = PAGES.reduce((n, p) => n + p.images.length, 0);
const vids = PAGES.reduce((n, p) => n + (p.videos || []).length, 0);
if (DATER) {
  /* le plan servi (dist/) et l'état versionné, écrits ensemble */
  writeFileSync(join(DIST, "sitemap.xml"), xml, "utf8");
  writeFileSync(ETAT, JSON.stringify(neuf, null, 2) + "\n", "utf8");
  console.log(`[sitemap] dates : ${bouges} page(s) au contenu modifié depuis le dernier relevé` +
    (bouges ? ` → lastmod ${aujourdhui}` : " → toutes les dates conservées"));
} else {
  const datees = PAGES.filter((p) => dateDe(p.url)).length;
  console.log(`[sitemap] ${PAGES.length} pages · ${total} images · ${vids} vidéos · ${datees} date(s) connue(s), recalculées après le build`);
}
