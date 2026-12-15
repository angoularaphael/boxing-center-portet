/* =====================================================================
   NOËL À PORTET — UNE SEULE SOURCE (14 décembre 2026).

   Les Offres de Noël 2026 du réseau, jusqu'au 31/12 à 23 h 59 (heure de
   Paris). Faits relus sur la boutique (/offre-noel et /api/products) le
   14/12 : noel-6-mois 149 € (le comptant 6 mois est à 250 €), noel-3-mois
   99 € (le comptant 3 mois est à 150 €), badge et frais d'inscription
   compris, aucun prélèvement ensuite ; carte en une fois ou en 3x sans
   frais, PayPal en une fois ou en 3x si le compte est éligible. Le prix
   barré est un vrai prix : celui du comptant le reste de l'année.

   À PORTET, NOËL PREND LA FORME DU SITE : le BILLET. Le piège du site est
   un billet d'or au bord déchiré, au talon perforé, avec son numéro de
   série ; la plaque au-dessus du chat en est le talon. Le billet de Noël
   est le même objet dans la matière de « La nuit des braises » (le design
   de saison mis en pause le 14/12, branche noel-2026 de _fin-promo/portet,
   qui viendra ICI quand il sera fini) : la nuit, l'or, une étoile, et le
   rouge d'un tampon de contrôle, seule touche de rouge du site.

   UNE constante décide de tout : NOEL_FIN. Elle est lue
     · au BUILD par vite.config.ts (plugin bcp-noel) : un build lancé après
       cette heure ne publie plus rien de Noël ;
     · dans le NAVIGATEUR par le script de tête (teteNoel), qui pose
       html[data-noel] tant que l'heure n'est pas passée, html[data-noel-fini]
       ensuite : le CSS efface alors tout [data-noel-seul], sans déploiement ;
     · par billet-noel.ts, piege.ts, layout.ts, l'assistant, api/chat.js et
       scripts/generate-llms.mjs.
   scripts/garde-noel.mjs fait tomber le build si la date est recopiée.
   ===================================================================== */

export const NOEL_FIN = "2026-12-31T23:59:59+01:00";
const FIN = Date.parse(NOEL_FIN);

/** Vrai tant que l'offre court. `t` permet d'essayer une autre heure. */
export const offreNoel = (t = Date.now()) => t < FIN;

/* Le texte du bouton est imposé, mot pour mot, sur tout le réseau. */
export const BOUTON_NOEL = "JE PROFITE DES OFFRES DE NOËL";
export const INCLUS = "Badge et frais d’inscription inclus";
export const PAIEMENT = "Carte bancaire en une fois ou en 3x sans frais, PayPal en une fois ou en 3x si ton compte est éligible";

/* UTM : la source dit le site, le support l'endroit du clic, le contenu
   (quand il y en a un) la page ou le choix « pour moi / à offrir ». */
const PAGE = "https://boutique.boxingcenter.fr/offre-noel";
export function lienNoel(support, contenu = "") {
  const q = new URLSearchParams({ utm_source: "boxing-center-portet.fr", utm_medium: support, utm_campaign: "noel-2026" });
  if (contenu) q.set("utm_content", contenu);
  return `${PAGE}?${q}`;
}

/* Les deux formules, dans l'ordre imposé : six mois, puis trois. Le numéro
   de série suit la règle des billets d'or (36,99 € → N° 3699). */
export const OFFRES_NOEL = [
  { cle: "noel-6", duree: "6 mois", prix: 149, barre: 250, serie: "14900", eco: "101 € de moins, soit moins de 25 € par mois", mois: "moins de 25 € par mois" },
  { cle: "noel-3", duree: "3 mois", prix: 99, barre: 150, serie: "9900", eco: "51 € de moins que le comptant", mois: "33 € par mois" },
];

/** L'économie, qui doit SAUTER aux yeux (Eddy, 15/12) : un tampon rouge
    « −101 € », et dessous, en italique, ce que ça fait par mois. */
export const ecoNoel = (o) =>
  `<span class="bn-eco" aria-hidden="true"><b>−${o.barre - o.prix} €</b><i>${o.mois}</i></span>`;

/** Le prix tel qu'on le voit (149, « € » en exposant, 250 barré) et tel
    qu'on l'entend : un lecteur d'écran dit « 149 euros au lieu de 250 euros ». */
export const prixNoel = (o) =>
  `<span class="bn-prix"><span class="bn-prix__vu" aria-hidden="true"><b>${o.prix}</b><i>€</i><s>${o.barre} €</s></span><span class="sr-only">${o.prix} euros au lieu de ${o.barre} euros</span></span>`;

/* Le compte des jours, au calendrier de Paris : « J-17 » le 14 décembre,
   « dernier jour » le 31. */
const JOUR_PARIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
export function joursRestants(t = Date.now()) {
  const [j, m, a] = JOUR_PARIS.format(new Date(t)).split("/").map(Number);
  return Math.round((Date.UTC(2026, 11, 31) - Date.UTC(a, m - 1, j)) / 864e5);
}
export function compteNoel(t = Date.now()) {
  const n = joursRestants(t);
  return n <= 0
    ? { court: "dernier jour", long: "Dernier jour : le billet se ferme ce soir à minuit" }
    : { court: `J-${n}`, long: n === 1 ? "Encore un jour : le billet se ferme demain soir" : `Encore ${n} jours pour le prendre` };
}

/* ========================= CE QUE LE BUILD CUIT =========================
   vite.config.ts (plugin bcp-noel) pose ces morceaux dans CHAQUE page, et
   seulement si le build a lieu avant NOEL_FIN. La navigation douce
   (src/router.ts) échange #page avec le HTML cuit des autres pages : les
   billets voyagent avec, le bandeau (hors de #page) reste en place. */

/** Le script de tête : data-noel avant la première peinture (la hauteur du
    bandeau est réservée, rien ne saute), la croix du bandeau (24 h), les
    comptes de jours. Sans dépendance : il marche aussi sur 404.html. */
export function teteNoel() {
  return `<script>(function(){var d=document.documentElement,f=Date.parse(${JSON.stringify(NOEL_FIN)});if(Date.now()>=f){d.setAttribute("data-noel-fini","");return}d.setAttribute("data-noel","");try{var t=+localStorage.getItem("bcp-noel-bandeau");if(t&&Date.now()-t<864e5)d.setAttribute("data-noel-clos","")}catch(e){}
document.addEventListener("click",function(e){var x=e.target.closest&&e.target.closest(".bn-bande__x");if(!x)return;d.setAttribute("data-noel-clos","");try{localStorage.setItem("bcp-noel-bandeau",String(Date.now()))}catch(e){}setTimeout(function(){dispatchEvent(new Event("resize"))},30)});
document.addEventListener("DOMContentLoaded",function(){var p=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()).split("/"),n=Math.round((Date.UTC(2026,11,31)-Date.UTC(+p[2],+p[1]-1,+p[0]))/864e5);[].forEach.call(document.querySelectorAll("[data-noel-j]"),function(el){el.textContent=n<=0?"dernier jour":"J-"+n})})})();</script>
<script>window.NOEL_SAISON={fin:${JSON.stringify(NOEL_FIN)},matiere:"braises",geste:"etoile",muet:function(){var b=document.getElementById("sound");return !!b&&/Activer/.test(b.getAttribute("aria-label")||"")},zone:".hero",objet:function(){var h=document.querySelector(".hero");if(!h||h.querySelector(".bp-astuce"))return;var a=document.createElement("p");a.className="noel-astuce bp-astuce";a.setAttribute("aria-hidden","true");a.setAttribute("data-noel-seul","");a.textContent=matchMedia("(pointer: coarse)").matches?"✦ Joyeux Noël · touchez le ciel":"✦ Joyeux Noël · cliquez dans le ciel : allumez votre étoile";h.appendChild(a)},premierGeste:function(){var a=document.querySelector(".bp-astuce");if(a)a.classList.add("is-vu")},opacite:.95,nombre:innerWidth<760?22:38,z:79,cadre:function(){var n=document.getElementById("nav");if(!n||n.querySelector(".bp-constellation"))return;var p=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",day:"2-digit",month:"2-digit"}).format(new Date()).split("/"),j=+p[1]===12?+p[0]:31,c=document.createElement("div");c.className="bp-constellation";c.setAttribute("aria-hidden","true");var h="";for(var i=1;i<=31;i++)h+='<i class="'+(i<j?"is-passe":i===j?"is-jour":"")+'" style="--i:'+i+'"></i>';c.innerHTML=h;n.appendChild(c)}};</script>
<script src="/noel/noel-saison.js?v=3" defer></script>`;
}

/** La bande du haut : une ligne, refermable, bordée d'une perforation —
    la bande qu'on détache d'un carnet de billets. */
export function bandeNoel() {
  const [six, trois] = OFFRES_NOEL;
  return `<div class="bn-bande" data-noel-seul role="region" aria-label="Offres de Noël">`
    + `<a class="bn-bande__lien" href="${lienNoel("bandeau")}">`
    + `<span class="bn-etoile" aria-hidden="true"></span>`
    + `<span class="bn-bande__long">Noël à Portet-sur-Garonne · <b>6 mois 149 €</b> <s aria-hidden="true">250 €</s><span class="sr-only"> au lieu de 250 €</span> · <b>3 mois 99 €</b> <s aria-hidden="true">150 €</s><span class="sr-only"> au lieu de 150 €</span> · badge et inscription compris</span>`
    + `<span class="bn-bande__court">Noël · <b>6 mois ${six.prix} €</b> <s aria-hidden="true">${six.barre} €</s><span class="sr-only"> au lieu de ${six.barre} €, ou 3 mois à ${trois.prix} €</span></span>`
    + `<span class="bn-bande__j bn-bande__j--chrono" data-noel-chrono>jusqu’au 31/12</span><span class="bn-bande__go" aria-hidden="true">→</span></a>`
    + `<button class="bn-bande__x" type="button" aria-label="Fermer le bandeau des offres de Noël"><span aria-hidden="true">✕</span></button></div>`;
}

/** LE BILLET DE NOËL. Même silhouette que les billets d'or (bord déchiré,
    talon perforé, numéro de série), autre matière. Tout le billet est un
    seul lien, vers la page de Noël de la boutique, qui présente les deux
    formules côte à côte.
      ou : « accueil » (le héros), ou le nom de la page (utm_content). */
export function billetNoel(ou, { support = "piege", txt = "", affiche = false, compact = false } = {}) {
  const prix = OFFRES_NOEL.map((o) => `<span class="bn-offre"><span class="bn-offre__d">${o.duree}</span>${prixNoel(o)}${ecoNoel(o)}</span>`).join("");
  const lu = "Offres de Noël, jusqu’au 31 décembre : 6 mois à 149 euros au lieu de 250, ou 3 mois à 99 euros au lieu de 150, badge et frais d’inscription inclus. Ouvre la page de Noël de la boutique.";
  return `<a class="billet billet--noel${affiche ? " billet--affiche" : ""}${compact ? " billet--compact" : ""}" data-noel-seul href="${lienNoel(support, ou)}" target="_blank" rel="noopener" aria-label="${lu}">`
    + (affiche ? `<span class="bn-affiche" aria-hidden="true"><img src="/noel/ring-sapin-640.webp" srcset="/noel/ring-sapin-640.webp 640w, /noel/ring-sapin-1200.webp 1200w" sizes="(min-width: 720px) 300px, 92vw" width="640" height="332" alt="" loading="lazy" decoding="async" /></span>` : "")
    + `<span class="billet__corps">`
    + `<span class="billet__sur"><span class="bn-etoile" aria-hidden="true"></span>Le billet de Noël ·&nbsp;<span class="bn-chrono" data-noel-chrono>jusqu’au 31/12</span></span>`
    + `<span class="bn-offres" aria-hidden="true">${prix}</span>`
    + `<span class="billet__cond">${INCLUS}</span>`
    + (txt ? `<span class="billet__txt">${txt}</span>` : "")
    + `</span>`
    + `<span class="billet__talon" aria-hidden="true">`
    + `<span class="bn-tampon" data-noel-j>jusqu’au 31/12</span>`
    + `<span class="bn-mentions"><span class="billet__mention">5 salles</span><span class="billet__mention">Cours illimités</span><span class="billet__mention">Rien de prélevé ensuite</span></span>`
    + `<span class="billet__go">${BOUTON_NOEL} <i>→</i></span>`
    + `<span class="billet__serie">BCP · HIVER 26 · N° 14900 / 9900</span>`
    + `</span></a>`;
}

/** Deux offres en JSON-LD, rattachées à la salle (#localbusiness). Posées
    seulement dans les pages qui DÉFINISSENT cette entité. */
export function jsonLdNoel() {
  const offre = (o) => ({
    "@type": "Offer",
    "@id": `https://boxing-center-portet.fr/#offre-noel-${o.duree.replace(" ", "-")}`,
    name: `Offre de Noël Boxing Center — ${o.duree} d’abonnement`,
    description: `${o.duree} de cours illimités dans les 5 salles Boxing Center de Toulouse et de son agglomération, dont Portet-sur-Garonne, badge et frais d’inscription inclus, aucun prélèvement ensuite. Jusqu’au 31 décembre 2026 à 23 h 59.`,
    price: `${o.prix}.00`,
    priceCurrency: "EUR",
    priceSpecification: [
      { "@type": "UnitPriceSpecification", price: `${o.prix}.00`, priceCurrency: "EUR" },
      { "@type": "UnitPriceSpecification", priceType: "https://schema.org/StrikethroughPrice", price: `${o.barre}.00`, priceCurrency: "EUR" },
    ],
    validThrough: NOEL_FIN,
    availability: "https://schema.org/InStock",
    url: PAGE,
    offeredBy: { "@id": "https://boxing-center-portet.fr/#localbusiness" },
  });
  return `<script type="application/ld+json" data-noel-ld>${JSON.stringify({ "@context": "https://schema.org", "@graph": OFFRES_NOEL.map(offre) })}</script>`;
}

/** L'entrée de Noël : un lien doré dans la barre ; un bouton de nuit en
    tête du menu et des deux abonnements du pied de page. Rien après l'heure. */
export function navNoel(ou) {
  if (!offreNoel()) return "";
  if (ou === "pilule") return `<a class="btn btn--noel-pilule" data-noel-seul href="${lienNoel("nav", "pilule")}" target="_blank" rel="noopener" aria-label="Offre de Noël : 6 mois à 149 € au lieu de 250 €, 101 € de moins, jusqu’au 31 décembre"><span class="bn-etoile" aria-hidden="true"></span><span class="long">Noël · 6 mois </span><b>149 €</b><s>250 €</s><em class="bn-pilule__eco">−101 €</em></a>`;
  return ou === "barre"
    ? `<a class="nav__noel" data-noel-seul href="${lienNoel("nav", "barre")}" target="_blank" rel="noopener" aria-label="Offres de Noël : 6 mois à 149 €, 3 mois à 99 €"><span class="bn-etoile" aria-hidden="true"></span>Noël</a>`
    : `<a class="btn btn--noel-nuit" data-noel-seul href="${lienNoel(ou === "pied" ? "piege" : "nav", ou)}" target="_blank" rel="noopener" aria-label="Offres de Noël : 6 mois à 149 € au lieu de 250 €, 3 mois à 99 € au lieu de 150 €, badge et frais d’inscription inclus"><span class="bn-etoile" aria-hidden="true"></span>Noël · 149<small>€</small> / 99<small>€</small></a>`;
}

/* ======================== CE QUE DIT L'ASSISTANT ======================== */
export const REPONSE_NOEL =
  "Jusqu’au 31 décembre à 23 h 59, deux offres de Noël : 6 mois à 149 € au lieu de 250 €, ou 3 mois à 99 € au lieu de 150 €. " +
  "Le badge et les frais d’inscription sont inclus, et rien n’est prélevé ensuite. Tous les cours des 5 salles Boxing Center, dont Portet. " +
  "Paiement par carte en une fois ou en 3x sans frais, ou PayPal. Ça s’offre aussi : l’inscription se fait au nom de la personne, qui récupère son badge à l’accueil.";
