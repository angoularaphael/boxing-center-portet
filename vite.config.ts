import { defineConfig, type PluginOption } from "vite";
import { resolve } from "path";
import { readFileSync } from "fs";
import { roleHtml } from "./src/role-liens.mjs";
import { NAV, PIED_INFOS } from "./src/nav.mjs";
import { prixHtml, prixSchema } from "./src/prix.mjs";
import { offreNoel, teteNoel, bandeNoel, billetNoel, jsonLdNoel, navNoel, lienNoel, cartesNoelGrille, boutonNoel, PHRASES_NOEL, TARIFS_DD_NOEL, nb } from "./src/noel.mjs";

const page = (p: string) => resolve(__dirname, p);

/* Les pages de discipline (/activites/<slug>/) : écrites par
   scripts/generate-disciplines.mjs, déclarées ici pour le build, et reliées
   aux cartes de l'admin par leur nom (une carte sans page reste sans lien). */
const DISC_PAGES: { slug: string; nom: string; noms?: string[] }[] =
  JSON.parse(readFileSync(page("src/disciplines-liens.json"), "utf8"));
const normD = (s: string) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const lienD = (nom: string) => {
  const n = normD(nom);
  const p = DISC_PAGES.find((x) => [x.nom, ...(x.noms || [])].some((a) => normD(a) === n));
  return p ? `/activites/${p.slug}/` : "";
};

/* Les pages de coach (/coachs/<slug>/) : écrites par scripts/generate-coachs.mjs.
   Avant le tout premier build la table n'existe pas encore : elle vaut []. */
let COACH_PAGES: { slug: string; nom: string }[] = [];
try { COACH_PAGES = JSON.parse(readFileSync(page("src/coachs-liens.json"), "utf8")); } catch { COACH_PAGES = []; }
/* Les conseils du club (/conseils/<slug>/) : écrits par scripts/generate-conseils.mjs. */
let CONSEIL_PAGES: { slug: string; pied?: string; titre?: string }[] = [];
try { CONSEIL_PAGES = JSON.parse(readFileSync(page("src/conseils-liens.json"), "utf8")); } catch { CONSEIL_PAGES = []; }
const lienC = (nom: string) => { const p = COACH_PAGES.find((x) => x.nom === nom); return p ? `/coachs/${p.slug}/` : ""; };

// Bake editable per-page SEO (from content.json) into each page's static HTML at
// build time → fully crawlable + editable via /admin (publish triggers a rebuild).
const escAttr = (s: string) => String(s).replace(/"/g, "&quot;");
function seoBakePlugin() {
  return {
    name: "bcp-seo-bake",
    transformIndexHtml: {
      order: "pre" as const,
      handler(html: string, ctx: { path?: string; filename?: string }) {
        let content: any = {};
        try { content = JSON.parse(readFileSync(page("src/content.json"), "utf8")); } catch { return html; }
        const seo: Record<string, { title?: string; description?: string }> = content.seo || {};
        const file = (ctx.path || ctx.filename || "").replace(/\\/g, "/");
        // Les dossiers à trait d'union comptent aussi (premiere-seance,
        // seance-offerte) : sans le tiret, la clé retombait sur « home ».
        // Et seul /index.html est l'accueil : 404.html (ou toute autre page
        // à la racine) n'a pas de clé — on ne touche pas à ses métas, sinon
        // la page « introuvable » s'annonçait comme la page d'accueil.
        const m = file.match(/\/([a-z0-9-]+)\/index\.html$/);
        const key = m ? m[1] : /(^|\/)index\.html$/.test(file) ? "home" : "";

        /* TOUT LE CONTENU CUIT DANS LE HTML — même raison que les prix :
           les robots des IA n'exécutent pas le JavaScript. Sans ça, ils
           lisaient un site sans disciplines, sans publics, sans planning,
           sans page activités, et SANS LES QUATRE VALEURS DU CLUB. Le JS
           réécrit ensuite chaque grille à l'identique (innerHTML), donc
           aucun doublon ; et si le JS tombe, la page reste lisible. */
        {
          const e = (s: any) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          const remplir = (id: string, cls: string, dedans: string) => {
            const rx = new RegExp(`(<div class="${cls}" id="${id}"[^>]*>|<div id="${id}"[^>]*class="${cls}"[^>]*>)\s*(</div>)`);
            if (dedans) html = html.replace(rx, `$1${dedans}$2`);
          };
          const D: any[] = content.disciplines || [];
          const n = String(D.length).padStart(2, "0");
          /* Chaque carte mène à sa page de discipline quand elle existe. */
          const ouvre = (d: any, cls: string, attrs = "") => {
            const h = lienD(d.name);
            return h ? `<a class="${cls}" href="${h}"${attrs}>` : `<article class="${cls}"${attrs}>`;
          };
          const ferme = (d: any) => (lienD(d.name) ? "</a>" : "</article>");
          const va = (d: any, cls: string) =>
            lienD(d.name) ? `<span class="${cls}">Voir la discipline <span aria-hidden="true">→</span></span>` : "";
          remplir("reel-track", "reel__track", D.map((d) => ouvre(d, "reel__frame")
            + `<span class="reel__num">${e(d.key)} / ${n}</span><span class="reel__tag">${e(d.tag)}</span>`
            + `<div class="reel__body"><h3 class="reel__name">${e(d.name)}</h3><p class="reel__desc">${e(d.desc)}</p>${va(d, "reel__go")}</div>` + ferme(d)).join(""));
          const carteDisc = (d: any, extra = "") => ouvre(d, `disc${extra}`, " data-reveal")
            + `<div class="disc__top"><span class="disc__key">${e(d.key)}</span><span class="disc__tag">${e(d.tag)}</span></div>`
            + `<div><h3 class="disc__name">${e(d.name)}</h3><p class="disc__desc">${e(d.desc)}</p>${va(d, "disc__go")}</div>` + ferme(d);
          remplir("disc-grid", "disc-grid", D.map((d) => carteDisc(d)).join(""));
          remplir("act-grid", "disc-grid", D.map((d) => carteDisc(d, " disc--img")).join(""));
          remplir("aud-grid", "aud-grid", (content.audiences || []).map((a: any) =>
            `<article class="aud" data-reveal><span class="aud__tag">${e(a.tag)}</span>`
            + `<h3 class="aud__title">${e(a.title)}</h3><p class="aud__desc">${e(a.desc)}</p></article>`).join(""));
          remplir("values-grid", "values", (content.values || []).map((v: any) =>
            `<article class="value" data-reveal><span class="value__n">${e(v.n)}</span>`
            + `<h3 class="value__title">${e(v.title)}</h3><p class="value__desc">${e(v.desc)}</p></article>`).join(""));
          /* Les cartes coachs — le repli HTML de la forge 3D (plainte mobile du
             patron). Cuites ici : visibles meme sans un octet de JavaScript. */
          remplir("team-cards", "team-cards", (content.team || []).map((m: any) =>
            `<article class="tcard${lienC(m.name) ? " tcard--lien" : ""}" data-reveal><img src="${e(m.img)}" alt="${e(m.name)} — ${e(m.role)}" loading="lazy" decoding="async" width="600" height="750" />`
            + `<div class="tcard__body"><h3>${lienC(m.name) ? `<a class="tcard__tout" href="${lienC(m.name)}">${e(m.name)}</a>` : e(m.name)}</h3><p class="tcard__role">${roleHtml(m.role)}</p><p class="tcard__desc">${e(m.desc)}</p>`
            /* Chaque carte mène à la page du coach. */
            + (lienC(m.name) ? `<a class="tcard__page" href="${lienC(m.name)}" tabindex="-1" aria-hidden="true">${/&/.test(m.name) ? "Leur page" : "Sa page"} <span aria-hidden="true">→</span></a>` : "")
            + `</div></article>`).join(""));
          /* Les trois grilles, cuites : lisibles sans JavaScript, par un crawler comme par un lecteur d'écran. */
          for (const [id, jours] of [["planning-grid", content.planning], ["planning-mma-grid", content.planningMma], ["planning-fitness-grid", content.planningFitness]] as [string, any[]][]) {
            remplir(id, "planning", (jours || []).map((c: any) =>
              `<div class="plan-col"><h3 class="plan-col__day">${e(c.day)}</h3>`
              + (c.items || []).map((i: any[]) => `<div class="plan-slot"><span class="plan-slot__t">${e(i[0])}</span><span class="plan-slot__n">${e(i[1])}</span></div>`).join("")
              + `</div>`).join(""));
          }

          /* LA GALERIE — la dernière grille encore vide, et la plus coûteuse.
             La page qui existe pour MONTRER la salle ne contenait pas une
             balise <img> : quarante-cinq clichés que Google Images ne pouvait
             pas indexer, faute d'exister dans le HTML. Le JS les peint ensuite
             avec leur srcset complet (imgAttrs) — on ne cuit ici que le
             strict nécessaire : la source, la légende en alt, les dimensions.
             Deux photos en `eager` : ce sont elles que le visiteur voit en
             premier, et le plus gros élément de la page. */
          /* Les dimensions, cuites aussi (audit du 13/09 : 45 images sans
             width/height, donc une page qui saute pendant le chargement). Le
             manifeste donne le ratio largeur/hauteur (ar) et les largeurs
             produites : on déclare la plus grande et la hauteur qui va avec. */
          let manGal: Record<string, { w: number[]; ar: number }> = {};
          try { manGal = JSON.parse(readFileSync(page("src/img-manifest.json"), "utf8")); } catch {}
          const dimsGal = (src: string) => {
            const m = manGal[src];
            if (!m || !m.w?.length || !m.ar) return "";
            const w = Math.max(...m.w);
            return ` width="${w}" height="${Math.round(w / m.ar)}"`;
          };
          remplir("gallery", "gallery", (content.gallery || []).map((g: any, i: number) =>
            `<figure class="shot ${g.span === "wide" ? "shot--wide" : g.span === "tall" ? "shot--tall" : ""}" data-gal-idx="${i}">`
            + `<img src="${e(g.src)}" alt="${e(g.label)}"${dimsGal(g.src)} ${i < 2 ? `loading="eager" fetchpriority="high"` : `loading="lazy"`} decoding="async" />`
            + `<figcaption class="shot__label">${e(g.label)}</figcaption></figure>`).join(""));
        }

        /* LES PRIX CUITS DANS LE HTML — les robots des IA (GPTBot,
           PerplexityBot, ClaudeBot) n'exécutent PAS le JavaScript : la grille
           des tarifs, rendue côté client, leur apparaissait VIDE. Ils
           citaient donc le club sans jamais connaître une seule offre. On
           écrit les cartes au build ; le JS réécrit ensuite le même contenu
           (idempotent), et le visiteur sans JavaScript voit les prix. */
        if (Array.isArray(content.tarifs) && content.tarifs.length) {
          const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          /* L'ancre de la formule (#tarif-baby-boxe) : les pages de discipline y renvoient. */
          const ancre = (nom: string) => "tarif-" + String(nom || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
          const cartes = content.tarifs.map((t: any) => {
            const badge = t.badge ? `<span class="tarif__badge">${esc(t.badge)}</span>`
              : t.feature ? '<span class="tarif__badge">Le plus choisi</span>' : "";
            const cta = t.href
              ? `<a class="btn ${t.feature ? "btn--primary" : "btn--ghost"} tarif__cta" href="${esc(t.href)}" target="_blank" rel="noopener">${esc(t.cta || "Je choisis cette formule")}</a>`
              : "";
            return `<div class="tarif ${t.feature ? "tarif--feature" : ""}" id="${ancre(t.name)}" data-reveal>${badge}`
              + `<span class="tarif__name">${esc(t.name)}</span>`
              + `<span class="tarif__price">${prixHtml(t.price, esc)}<small> ${esc(t.unit || "")}</small></span>`
              + `<p class="tarif__note">${esc(t.note || "")}</p>${cta}</div>`;
          }).join("");
          html = html.replace(/(<div class="tarifs" id="tarifs-grid"[^>]*>)\s*(<\/div>)/, `$1${cartes}$2`);
        }

        // Preload the gallery's first (LCP) image with its responsive variants,
        // kept in sync with the editable content at every publish/rebuild.
        if (key === "galerie") {
          try {
            const first = content.gallery?.[0];
            const sizes = first?.span === "wide" ? "(max-width: 760px) 100vw, 66vw" : "(max-width: 760px) 100vw, 33vw";
            // même ratio de recadrage que le rendu (src/img.ts) pour que le preload soit réellement utilisé
            const ar = first?.span === "wide" ? "16:9" : first?.span === "tall" ? "4:5" : "3:2";
            let ss = "";
            const man = JSON.parse(readFileSync(page("src/img-manifest.json"), "utf8"));
            const e = first?.src && man[first.src];
            if (e) {
              const base = "/img/opt/" + first.src.slice("/img/".length).replace(/\.[a-z]+$/i, "");
              ss = e.w.map((w: number) => `${base}-${w}.webp ${w}w`).join(", ");
            } else {
              // première photo uploadée via l'admin (Cloudinary) : preload des variantes transformées
              const c = first?.src?.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!\w+_)(.+)$/);
              if (c) ss = [480, 960, 1440].map((w) => `${c[1]}f_auto,q_auto,c_fill,g_auto,ar_${ar},w_${w}/${c[2]} ${w}w`).join(", ");
            }
            if (ss) {
              html = html.replace("</head>", `  <link rel="preload" as="image" href="${escAttr(first.src)}" imagesrcset="${escAttr(ss)}" imagesizes="${sizes}" fetchpriority="high" />\n</head>`);
            }
          } catch {}
        }

        const meta = seo[key];
        if (meta) {
          if (meta.title) {
            html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escAttr(meta.title)}</title>`);
            html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${escAttr(meta.title)}$2`);
          }
          if (meta.description) {
            html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${escAttr(meta.description)}$2`);
            html = html.replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${escAttr(meta.description)}$2`);
          }
        }

        /* GEO + MAILLAGE : les crawlers légers et les visiteurs sans JS doivent
           recevoir la navigation et le pied de page, pas deux conteneurs vides.
           mountLayout remplace ces replis à l'identique quand JavaScript démarre. */
        if (!html.includes('href="/llms.txt"')) {
          html = html.replace("</head>", `  <link rel="alternate" type="text/plain" href="/llms.txt" title="Informations pour assistants IA" />\n  <link rel="alternate" type="text/plain" href="/llms-full.txt" title="Fiche complète pour assistants IA" />\n</head>`);
        } else if (!html.includes('href="/llms-full.txt"')) {
          html = html.replace("</head>", `  <link rel="alternate" type="text/plain" href="/llms-full.txt" title="Fiche complète pour assistants IA" />\n</head>`);
        }
        const site = content.site || {};
        const addr = site.address || {};
        const nap = `Boxing Center Portet — ${addr.street || "61 route d’Espagne"}, ${addr.zip || "31120"} ${addr.city || "Portet-sur-Garonne"} — <a href="tel:+33956653782">${site.phone || "09 56 65 37 82"}</a> — <a href="mailto:${site.email || "boxingcenterportet@gmail.com"}">${site.email || "boxingcenterportet@gmail.com"}</a> — Lun–Sam 10h00–21h30`;
        /* La table de src/nav.mjs, la même que celle du JavaScript (12/10) : la
           copie tenue ici avait perdu /club-de-boxe-portet/ et /conseils/, que
           le HTML sans JavaScript ne liait donc presque jamais. */
        const NAV_PUBLIC = NAV.map((n) => [n.href, n.label, n.top !== false] as const);
        const chemin = key === "home" ? "/" : key ? `/${key}/` : "";
        const lien = ([href, label]: readonly [string, string, boolean]) =>
          `<a href="${href}"${href === chemin ? ' aria-current="page"' : ""}>${label}</a>`;
        const liensHaut = NAV_PUBLIC.filter((n) => n[2]).map(lien).join("");
        const liensTous = NAV_PUBLIC.map(lien).join("");
        const navStatique = `<div id="site-nav">
          <nav class="nav" aria-label="Navigation principale">
            <div class="nav__inner">
              <a class="brand" href="/" aria-label="Boxing Center Portet — accueil"><span class="dot"></span><img class="brand__logo" src="/logo-nav.png" alt="Boxing Center" width="150" height="71" /><span class="brand__loc">Portet</span></a>
              <div class="nav__links">${liensHaut}</div>
              <div class="nav__right"><a class="nav__ext" href="https://boxingcenter.fr/" rel="noopener">Le groupe</a><a class="nav__ext" href="https://boutique.boxingcenter.fr/?utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026" rel="noopener">Boutique</a><a class="btn btn--saison" href="https://boutique.boxingcenter.fr/abonnements?utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026#prelevement" rel="noopener" aria-label="Abonnements sans engagement : étudiant 36,99 €, adulte 44,99 € toutes les 4 semaines">Sans engagement · 36<small>€99</small> / 44<small>€99</small></a></div>
            </div>
          </nav>
          <nav class="menu" aria-label="Toutes les pages du club"><div class="menu__nav">${liensTous}</div></nav>
        </div>`;
        html = html.replace('<div id="site-nav"></div>', navStatique);
        /* Les deux abonnements du pied de page entrent aussi dans le HTML
           statique, Étudiants d'abord : un robot qui n'exécute rien lit le
           montant exact avant que layout.ts remonte la version interactive. */
        const OFFRES = [
          ["https://boutique.boxingcenter.fr/inscription?product=etudiants-4-semaines&utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026", "Étudiant — 36,99 € toutes les 4 semaines, sans engagement, carte étudiante requise"],
          ["https://boutique.boxingcenter.fr/inscription?product=44-99-4-semaines&utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026", "Adulte — 44,99 € toutes les 4 semaines, sans engagement"],
        ];
        const liensOffres = OFFRES.map(([h, t]) => `<a href="${h}" rel="noopener" data-hors-noel>${t}</a>`).join("");
        /* les sites de proximité, dans le pied CUIT aussi : c'est lui que lisent les robots */
        const PROCHES: { ville: string; url: string }[] = JSON.parse(readFileSync(page("src/proches.json"), "utf8"));
        const footerStatique = `<div id="site-footer"><footer class="footer"><div class="wrap">
          <div class="footer__grid">
            <div><div class="footer__big">Prêt à<br>monter sur<br>le ring ?</div><nav class="footer-offres" aria-label="Nos offres">${liensOffres}</nav></div>
            <div><h4>Le club</h4>${NAV_PUBLIC.slice(1).map(lien).join("")}</div>
            <div><h4>Disciplines</h4>${DISC_PAGES.map((p) => `<a href="/activites/${p.slug}/">${p.nom}</a>`).join("")}<h4 class="footer__suite">Conseils matériel</h4>${CONSEIL_PAGES.map((p) => `<a href="/conseils/${p.slug}/">${p.pied || p.titre || p.slug}</a>`).join("")}</div>
            <div><h4>Contact</h4><address class="geo-nap">${nap}</address></div>
          </div>
          <p class="footer__proches">Boxing Center près de chez toi : ${PROCHES.map((p) => `<a href="${p.url}" rel="noopener">${p.ville}</a>`).join(" · ")}</p>
          <div class="footer__bottom"><span>© ${new Date().getFullYear()} ${site.name || "Boxing Center Portet"}</span><nav class="footer__infos" aria-label="Informations sur le site">${PIED_INFOS.map((n) => `<a href="${n.href}">${n.label}</a>`).join("")}</nav></div>
        </div></footer></div>`;
        html = html.replace('<div id="site-footer"></div>', footerStatique);

        const ORIGIN = "https://boxing-center-portet.fr";
        const PAGE: Record<string, [string, string]> = {
          "premiere-seance": ["Ta première séance", "/premiere-seance/"],
          activites: ["Activités", "/activites/"],
          boxeurs: ["Nos Boxeurs", "/boxeurs/"],
          partenaires: ["Partenaires", "/partenaires/"],
          salles: ["Le club", "/salles/"],
          coachs: ["Coachs", "/coachs/"],
          galerie: ["Galerie", "/galerie/"],
          plannings: ["Planning", "/plannings/"],
          tarifs: ["Tarifs", "/tarifs/"],
          contact: ["Contact", "/contact/"],
        };
        const ld = (obj: unknown) => `<script type="application/ld+json" data-seo="1">${JSON.stringify(obj)}</script>\n`;
        let extraLd = "";
        const crumb = PAGE[key];
        if (crumb) {
          extraLd += ld({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Accueil", item: `${ORIGIN}/` },
              { "@type": "ListItem", position: 2, name: crumb[0], item: `${ORIGIN}${crumb[1]}` },
            ],
          });
        }
        if (key === "tarifs") {
          extraLd += ld({
            "@context": "https://schema.org",
            "@type": "OfferCatalog",
            "@id": `${ORIGIN}/tarifs/#catalog`,
            name: "Tarifs — Boxing Center Portet",
            url: `${ORIGIN}/tarifs/`,
            itemListElement: (content.tarifs || []).map((t: any) => ({
              "@type": "Offer",
              name: t.name,
              price: prixSchema(t.price),
              priceCurrency: "EUR",
              description: t.note,
              /* une adresse canonique dans les données structurées : sans le traçage de campagne */
              url: (t.href || "").replace(/[?&]utm_[^&#]*/g, "").replace(/^([^?#]*)&/, "$1?") || `${ORIGIN}/tarifs/`,
              availability: "https://schema.org/InStock",
            })),
          });
        } else if (key === "activites") {
          extraLd += ld({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Disciplines — Boxing Center Portet",
            itemListElement: (content.disciplines || []).map((d: any, i: number) => ({
              "@type": "ListItem", position: i + 1, name: d.name, description: d.desc,
              ...(lienD(d.name) ? { url: `${ORIGIN}${lienD(d.name)}` } : {}),
            })),
          });
        } else if (key === "coachs") {
          extraLd += ld({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Coachs — Boxing Center Portet",
            itemListElement: (content.team || []).map((m: any, i: number) => ({
              "@type": "ListItem",
              position: i + 1,
              item: {
                "@type": "Person",
                name: m.name,
                jobTitle: m.role,
                description: m.desc,
                worksFor: { "@id": `${ORIGIN}/#organization` },
              },
            })),
          });
        }
        if (extraLd) html = html.replace("</head>", extraLd + "</head>");

        return html;
      },
    },
  };
}

// Dev/preview only: serve the backoffice at the clean /admin URL (in production
// Vercel resolves the directory index itself, no filename ever shows).
function adminUrlPlugin() {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url === "/admin" || req.url === "/admin/") req.url = "/admin/index.html";
    next();
  };
  return {
    name: "bcp-admin-url",
    configureServer(server: { middlewares: { use: (fn: typeof rewrite) => void } }) { server.middlewares.use(rewrite); },
    configurePreviewServer(server: { middlewares: { use: (fn: typeof rewrite) => void } }) { server.middlewares.use(rewrite); },
  };
}

/* ============ LE BOT, EN LOCAL ==================================== *
   Vite ne sert pas les fonctions serverless : `/api/chat` repondait 404 en
   dev, le widget basculait sur son repli, et on lisait « Je peux t'aider sur
   les offres... » a chaque question. Rien n'etait casse — il n'y avait
   personne au bout du fil, et on ne pouvait donc rien tester avant de
   deployer.

   Ce greffon charge api/chat.js et lui passe la requete avec l'interface
   minimale qu'elle attend. `apply: "serve"` : il n'existe qu'en dev, la
   production garde la vraie fonction Vercel.

   Les cles sont lues depuis .env ici meme. Vite ne les expose au serveur que
   prefixees VITE_ — et prefixer une cle d'API la publierait dans le bundle du
   navigateur. On ne le fait pas. */
function botDevPlugin(): PluginOption {
  return {
    name: "bcp-bot-dev",
    apply: "serve",
    configureServer(server) {
      try {
        const brut = readFileSync(resolve(__dirname, ".env"), "utf8");
        for (const ligne of brut.split(/\r?\n/)) {
          const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
          if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
        }
      } catch { /* pas de .env : le bot repondra 503, c'est deja plus clair qu'un 404 */ }

      server.middlewares.use("/api/chat", async (req, res) => {
        if (req.method !== "POST") { res.statusCode = 405; return res.end("POST attendu"); }
        let corps = "";
        req.on("data", (c) => { corps += c; });
        req.on("end", async () => {
          try {
            const mod = await server.ssrLoadModule("/api/chat.js");
            const faux = {
              method: "POST",
              headers: req.headers,
              body: corps ? JSON.parse(corps) : {},
            };
            const rep = {
              status(code: number) { res.statusCode = code; return this; },
              json(data: unknown) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); },
              setHeader(k: string, v: string) { res.setHeader(k, v); return this; },
              end(t?: string) { res.end(t); },
            };
            await mod.default(faux, rep);
          } catch (e) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: String((e as Error)?.message || e) }));
          }
        });
      });
    },
  };
}

/* NOËL (src/noel.mjs) — cuit dans CHAQUE page, et seulement si le build a
   lieu avant NOEL_FIN : un build lancé après le 31/12 à 23 h 59 ne publie
   plus rien de Noël. Après seoBakePlugin (même ordre « pre ») : la barre et
   le pied statiques sont déjà posés. Ce qui est cuit :
   · le script de tête (data-noel avant la première peinture) et la bande ;
   · un billet de Noël devant CHAQUE paire de billets d'or (les pièges) —
     Étudiant puis Adulte restent juste après ; sur /tarifs/, /activites/ et
     /premiere-seance/, c'est le billet-affiche, avec l'image de la campagne ;
   · le billet du héros, avant les deux boutons d'or de l'accueil ;
   · les deux offres en JSON-LD, dans la page qui DÉFINIT #localbusiness ;
   · le lien de la barre et la ligne du pied, pour qui lit sans JavaScript. */
const ENCARTS_NOEL: Record<string, { txt: string; amorce?: string }> = {
  tarifs: { txt: "Le reste de l’année, ces six mois se paient 250 € comptant.",
    amorce: "Jusqu’au 31 décembre, une place pour six ou trois mois se règle d’un seul coup." },
  activites: { txt: "Boxe anglaise, kick-boxing, MMA, grappling, lady boxing : tous les cours adultes des cinq salles." },
  "premiere-seance": { txt: "Une première séance, puis six mois de cours sans un prélèvement de plus." },
};
/* SAISON SEULE, PARTOUT (17/12, src/noel.mjs) — sur chaque page, ce qui
   vend encore l'étudiant et l'adulte reçoit sa version de Noël, et se
   marque [data-hors-noel] pour s'effacer jusqu'au 31 à minuit. */
const H2_RING_NOEL = `<span aria-hidden="true">149<small class="cts">€</small> ou 99<small class="cts">€</small>.</span><span class="sr-only">149 € ou 99 €.</span> <span class="tint">Payés une fois.</span>`;
function phraseNoel(html: string, morceau: string, noel: string, mode: string, cle: string): string {
  noel = nb(noel).replace(/<strong>([\s\S]*?)<\/strong>/g, (_, t) => `<a class="bn-lien" href="${lienNoel("phrase", cle)}" target="_blank" rel="noopener"><strong>${t}</strong></a>`);
  /* les espaces insécables (36,99 € des pages générées) comptent comme des espaces : même longueur, mêmes positions.
     On cherche dans <body> seulement : la même réponse vit aussi dans le JSON-LD de la FAQ, en tête de page, où la
     phrase de Noël ne trouvait aucun paragraphe et renonçait sans rien dire (FAQ restées sans Noël jusqu'au 17/12). */
  const corps = Math.max(0, html.indexOf("<body"));
  const i = html.replace(/[\u00a0\u202f]/g, " ").indexOf(morceau.replace(/[\u00a0\u202f]/g, " "), corps);
  if (i < 0) { console.warn(`[bcp-noel] ${cle} : phrase introuvable « ${morceau.slice(0, 48)} »`); return html; }
  const ouvertures = [...html.slice(corps, i).matchAll(/<(p|h2|dd)\b[^>]*>/g)];
  const o = ouvertures[ouvertures.length - 1];
  if (!o || o.index === undefined) { console.warn(`[bcp-noel] ${cle} : aucun paragraphe autour de « ${morceau.slice(0, 48)} »`); return html; }
  o.index += corps;
  const tag = o[1], debut = o.index, finOuv = debut + o[0].length, fin = html.indexOf(`</${tag}>`, i);
  if (fin < 0) return html;
  if (mode === "devant") return html.slice(0, finOuv) + `<span class="bn-phrase" data-noel-seul>${noel}</span> ` + html.slice(finOuv);
  if (mode === "apres") return html.slice(0, fin) + ` <span class="bn-phrase" data-noel-seul>${noel}</span>` + html.slice(fin);
  const marquee = o[0].replace(/^<(\w+)/, "<$1 data-hors-noel");
  let soeur = o[0].replace(/\s(data-trophee-remplace|data-hors-noel)(="")?/g, "");
  soeur = /class="/.test(soeur) ? soeur.replace(/class="([^"]*)"/, 'class="$1 bn-phrase"') : soeur.replace(/^<(\w+)/, '<$1 class="bn-phrase"');
  soeur = soeur.replace(/^<(\w+)/, "<$1 data-noel-seul");
  const apres = fin + tag.length + 3;
  return html.slice(0, debut) + marquee + html.slice(finOuv, apres) + soeur + noel + `</${tag}>` + html.slice(apres);
}
function saisonSeule(html: string, key: string): string {
  for (const [cle, morceau, noel, mode] of PHRASES_NOEL) if (cle === key) html = phraseNoel(html, morceau, noel, mode, cle);
  if (key === "home") html = phraseNoel(html, '36<small class="cts">€99</small> ou 44<small class="cts">€99</small>', H2_RING_NOEL, "remplace", key);
  /* /tarifs/ : l'amorce qui annonçait la paire d'or */
  /* /tarifs/ garde l'amorce et la paire d'or, derrière le billet de Noël (Eddy, 17/12 au soir) */
  /* les blocs de fin : le bouton de Noël devant les deux boutons d'or (cachés jusqu'au 31) */
  for (let pos = 0; ;) {
    const c = html.indexOf('<div class="cta-block', pos);
    if (c < 0) break;
    const s = html.indexOf("</section>", c), b = html.indexOf('<a class="btn btn--saison"', c);
    if (b > 0 && (s < 0 || b < s)) { const ins = boutonNoel("cta", key); html = html.slice(0, b) + ins + html.slice(b); pos = b + ins.length + 20; }
    else pos = c + 20;
  }
  /* les pages de discipline : la ligne « Tarifs » de la fiche, les boutons vers les tarifs, la grille */
  html = html.replace(/<dd>Étudiants : 36,99[\s\u00a0]€[\s\S]*?<\/dd>/, (m) => m.replace("<dd>", "<dd data-hors-noel>") + `<dd class="bn-phrase" data-noel-seul>${TARIFS_DD_NOEL}</dd>`);
  html = html.split('<a class="btn btn--primary" href="/tarifs/#tarif-etudiants">Voir les tarifs étudiant et adulte</a>')
    .join('<a class="btn bn-go" data-noel-seul href="/tarifs/#tarif-noel-6"><span class="bn-etoile" aria-hidden="true"></span>Voir les offres de Noël</a><a class="btn btn--primary" data-hors-noel href="/tarifs/#tarif-etudiants">Voir les tarifs étudiant et adulte</a>');
  html = html.replace(/(<div class="tarifs dp-tarifs"[^>]*>)/, (m) => m + cartesNoelGrille(key));
  html = html.replace(/<a class="tarif( tarif--feature)?" href="\/tarifs\/#tarif-(etudiants|adulte|comptant)"/g, (m) => m.replace("<a ", "<a data-hors-noel "));
  /* l'accueil et /tarifs/ : la grille cuite par seoBakePlugin */
  if (/<div class="tarifs" id="tarifs-grid"/.test(html)) {
    /* Noël en tête ; les offres courantes restent derrière (Eddy, 17/12 au soir) */
    html = html.replace(/(<div class="tarifs" id="tarifs-grid"[^>]*>)/, (m) => m + cartesNoelGrille(key));
  }
  return html;
}
function noelBakePlugin() {
  return {
    name: "bcp-noel",
    transformIndexHtml: {
      order: "pre" as const,
      handler(html: string, ctx: { path?: string; filename?: string }) {
        if (!offreNoel()) return html;
        const file = (ctx.path || ctx.filename || "").replace(/\\/g, "/");
        const m = file.match(/\/([a-z0-9-]+)\/index\.html$/);
        const key = m ? m[1] : /(^|\/)index\.html$/.test(file) ? "home" : "page";
        html = html.replace("</head>", `${teteNoel()}\n</head>`);
        html = html.replace(/<body[^>]*>/, (b) => b + bandeNoel());
        /* les pièges : un billet de Noël devant chaque paire de billets d'or */
        const encart = ENCARTS_NOEL[key];
        let n = 0;
        if (encart?.amorce) {
          /* /tarifs/ : l'amorce de la paire annonce « deux abonnements » ; le
             billet de Noël passe donc AVANT elle, avec la sienne. */
          html = html.replace(/(<p class="amorce">Pour commencer, deux abonnements)/,
            `<p class="amorce amorce--noel" data-noel-seul>${encart.amorce}</p>${billetNoel(key, { support: "encart", txt: encart.txt, affiche: true })}$1`);
        } else {
          html = html.replace(/<div class="billets/g, (d: string, i: number, tout: string) => {
            n++;
            const premier = n === 1 && encart;
            /* la paire compacte du ring (superposition plein écran) prend un billet compact */
            const compact = tout.startsWith('<div class="billets billets--compact', i);
            return (premier ? billetNoel(key, { support: "encart", txt: encart!.txt, affiche: true }) : billetNoel(n > 1 ? `${key}-${n}` : key, { compact })) + d;
          });
        }
        /* le héros de l'accueil : le billet, puis les deux boutons d'or */
        if (key === "home") {
          html = html.replace(/(<div class="hero__cta"[\s\S]*?)(<a class="btn btn--saison")/, (_, a, b) => a + billetNoel("accueil", { support: "encart" }) + `<span class="bn-saut" data-noel-seul aria-hidden="true"></span>` + b);
        }
        if (/"@id":\s*"https:\/\/boxing-center-portet\.fr\/#localbusiness",/.test(html)) {
          html = html.replace("</head>", `${jsonLdNoel()}\n</head>`);
        }
        html = html.replace('<div class="nav__links">', `<div class="nav__links">${navNoel("barre")}`);
        html = html.replace('<nav class="footer-offres" aria-label="Nos offres">',
          `<nav class="footer-offres" aria-label="Nos offres"><a href="${lienNoel("piege", "pied")}" rel="noopener" data-noel-seul>Noël, jusqu’au 31 décembre — 6 mois à 149 € au lieu de 250 €, 3 mois à 99 € au lieu de 150 €, badge et frais d’inscription inclus</a>`);
        return saisonSeule(html, key);
      },
    },
  };
}

export default defineConfig({
  base: "/",
  appType: "mpa",
  plugins: [seoBakePlugin(), noelBakePlugin(), adminUrlPlugin(), botDevPlugin()],
  build: {
    target: "es2020",
    cssMinify: true,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three"],
          gsap: ["gsap"],
        },
      },
      input: {
        main: page("index.html"),
        "premiere-seance": page("premiere-seance/index.html"),
        activites: page("activites/index.html"),
        salles: page("salles/index.html"),
        coachs: page("coachs/index.html"),
        boxeurs: page("boxeurs/index.html"),
        partenaires: page("partenaires/index.html"),
        galerie: page("galerie/index.html"),
        plannings: page("plannings/index.html"),
        tarifs: page("tarifs/index.html"),
        contact: page("contact/index.html"),
        about: page("about/index.html"),
        club: page("club-de-boxe-portet/index.html"),
        conseils: page("conseils/index.html"),
        ...Object.fromEntries(CONSEIL_PAGES.map((p) => [`conseil-${p.slug}`, page(`conseils/${p.slug}/index.html`)])),
        privacy: page("privacy/index.html"),
        404: page("404.html"),
        ...Object.fromEntries(DISC_PAGES.map((p) => [`disc-${p.slug}`, page(`activites/${p.slug}/index.html`)])),
        ...Object.fromEntries(COACH_PAGES.map((p) => [`coach-${p.slug}`, page(`coachs/${p.slug}/index.html`)])),
      },
    },
  },
});
