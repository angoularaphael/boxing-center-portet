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

/** « 149 € », « 6 mois » : jamais coupés en fin de ligne (le 17/12, « 149 / € pour six mois »
    et « 150 / € » tombaient sur deux lignes). Posé sur tout ce que ce module écrit. */
export const nb = (s) => String(s).replace(/(\d) (€|mois\b)/g, "$1\u00a0$2");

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
  nb(`<span class="bn-eco" aria-hidden="true"><b>−${o.barre - o.prix} €</b><i>${o.mois}</i></span>`);

/** Le prix tel qu'on le voit (149, « € » en exposant, 250 barré) et tel
    qu'on l'entend : un lecteur d'écran dit « 149 euros au lieu de 250 euros ». */
export const prixNoel = (o) => nb(
  `<span class="bn-prix"><span class="bn-prix__vu" aria-hidden="true"><b>${o.prix}</b><i>€</i><s>${o.barre} €</s></span><span class="sr-only">${o.prix} euros au lieu de ${o.barre} euros</span></span>`);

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
<script>window.NOEL_SAISON={fin:${JSON.stringify(NOEL_FIN)},matiere:"braises",geste:"etoile",muet:function(){try{return localStorage.getItem("bcp-muted")==="1"}catch(e){return false}},zone:".hero",objet:function(){var h=document.querySelector(".hero");if(!h||h.querySelector(".bp-astuce"))return;var a=document.createElement("p");a.className="noel-astuce bp-astuce";a.setAttribute("aria-hidden","true");a.setAttribute("data-noel-seul","");a.textContent=matchMedia("(pointer: coarse)").matches?"✦ Joyeux Noël · touchez le ciel":"✦ Joyeux Noël · cliquez dans le ciel : allumez votre étoile";h.appendChild(a)},premierGeste:function(){var a=document.querySelector(".bp-astuce");if(a)a.classList.add("is-vu")},opacite:.95,nombre:innerWidth<760?22:38,z:79,cadre:function(){var n=document.getElementById("nav");if(!n||n.querySelector(".bp-constellation"))return;var p=new Intl.DateTimeFormat("fr-FR",{timeZone:"Europe/Paris",day:"2-digit",month:"2-digit"}).format(new Date()).split("/"),j=+p[1]===12?+p[0]:31,c=document.createElement("div");c.className="bp-constellation";c.setAttribute("aria-hidden","true");var h="";for(var i=1;i<=31;i++)h+='<i class="'+(i<j?"is-passe":i===j?"is-jour":i===j+1?"is-demain":"")+'" style="--i:'+i+'"></i>';c.innerHTML=h;n.appendChild(c)}};</script>
<script src="/noel/noel-saison.js?v=4" defer></script>`;
}

/** La bande du haut : une ligne, refermable, bordée d'une perforation —
    la bande qu'on détache d'un carnet de billets. */
export function bandeNoel() {
  const [six, trois] = OFFRES_NOEL;
  return nb(`<div class="bn-bande" data-noel-seul role="region" aria-label="Offres de Noël">`
    + `<a class="bn-bande__lien" href="${lienNoel("bandeau")}">`
    + `<span class="bn-etoile" aria-hidden="true"></span>`
    + `<span class="bn-bande__long">Noël à Portet-sur-Garonne · <b>6 mois 149 €</b> <s aria-hidden="true">250 €</s><span class="sr-only"> au lieu de 250 €</span> · <b>3 mois 99 €</b> <s aria-hidden="true">150 €</s><span class="sr-only"> au lieu de 150 €</span> · badge et inscription compris</span>`
    + `<span class="bn-bande__court"><span class="bn-bande__noel">Noël · </span><b>6 mois ${six.prix} €</b> <s aria-hidden="true">${six.barre} €</s><span class="sr-only"> au lieu de ${six.barre} €, ou 3 mois à ${trois.prix} €</span></span>`
    + `<span class="bn-bande__j bn-bande__j--chrono" data-noel-chrono>jusqu’au 31/12</span><span class="bn-bande__go" aria-hidden="true">→</span></a>`
    + `<button class="bn-bande__x" type="button" aria-label="Fermer le bandeau des offres de Noël"><span aria-hidden="true">✕</span></button></div>`);
}

/** LE BILLET DE NOËL. Même silhouette que les billets d'or (bord déchiré,
    talon perforé, numéro de série), autre matière. Tout le billet est un
    seul lien, vers la page de Noël de la boutique, qui présente les deux
    formules côte à côte.
      ou : « accueil » (le héros), ou le nom de la page (utm_content). */
export function billetNoel(ou, { support = "piege", txt = "", affiche = false, compact = false } = {}) {
  const prix = OFFRES_NOEL.map((o) => `<span class="bn-offre"><span class="bn-offre__d">${o.duree}</span>${prixNoel(o)}${ecoNoel(o)}</span>`).join("");
  const lu = "Offres de Noël, jusqu’au 31 décembre : 6 mois à 149 euros au lieu de 250, ou 3 mois à 99 euros au lieu de 150, badge et frais d’inscription inclus. Ouvre la page de Noël de la boutique.";
  return nb(`<a class="billet billet--noel${affiche ? " billet--affiche" : ""}${compact ? " billet--compact" : ""}" data-noel-seul href="${lienNoel(support, ou)}" target="_blank" rel="noopener" aria-label="${lu}">`
    + (affiche ? `<span class="bn-affiche" aria-hidden="true"><img src="/noel/ring-sapin-1200.webp" width="1200" height="622" alt="" loading="lazy" decoding="async" /></span>` : "")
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
    + `</span></a>`);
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
  if (ou === "pilule" || ou === "pied" || ou === "menu") return `<a class="btn btn--noel-pilule${ou === "pilule" ? "" : " btn--noel-pilule-" + ou}" data-noel-seul href="${lienNoel(ou === "pied" ? "piege" : "nav", ou)}" target="_blank" rel="noopener" aria-label="Offre de Noël : 6 mois à 149 € au lieu de 250 €, 101 € de moins, jusqu’au 31 décembre"><span class="bn-etoile" aria-hidden="true"></span><span class="long">Noël · 6 mois </span><b>149 €</b><s>250 €</s><em class="bn-pilule__eco">−101 €</em></a>`;
  return ou === "barre"
    ? `<a class="nav__noel" data-noel-seul href="${lienNoel("nav", "barre")}" target="_blank" rel="noopener" aria-label="Offres de Noël : 6 mois à 149 €, 3 mois à 99 €"><span class="bn-etoile" aria-hidden="true"></span>Noël</a>`
    : `<a class="btn btn--noel-nuit" data-noel-seul href="${lienNoel(ou === "pied" ? "piege" : "nav", ou)}" target="_blank" rel="noopener" aria-label="Offres de Noël : 6 mois à 149 € au lieu de 250 €, 3 mois à 99 € au lieu de 150 €, badge et frais d’inscription inclus"><span class="bn-etoile" aria-hidden="true"></span>Noël · 149<small>€</small> / 99<small>€</small></a>`;
}

/* ======================== CE QUE DIT L'ASSISTANT ======================== */
export const REPONSE_NOEL =
  "Jusqu’au 31 décembre à 23 h 59, deux offres de Noël : 6 mois à 149 € au lieu de 250 €, ou 3 mois à 99 € au lieu de 150 €. " +
  "Le badge et les frais d’inscription sont inclus, et rien n’est prélevé ensuite. Tous les cours des 5 salles Boxing Center, dont Portet. " +
  "Paiement par carte en une fois ou en 3x sans frais, ou PayPal. Ça s’offre aussi : l’inscription se fait au nom de la personne, qui récupère son badge à l’accueil.";
/* ===================== SAISON SEULE, PARTOUT (17 décembre) =====================
   Eddy, le 17, deux captures à l'appui : « the 36 and 44 offers are still
   there ». Le 15, la barre et le héros ne vendaient plus que Noël ; la
   grille des tarifs, les billets d'or, les boutons du pied et des blocs de
   fin, les phrases de vente vendaient encore l'étudiant et l'adulte.
   Désormais, pendant Noël, AUCUNE offre courante ne se montre. Elle reste
   dans le HTML — [data-hors-noel], .billets, .btn--saison — : noel.css la
   cache tant que html[data-noel] est posé, elle revient seule à minuit le
   31, et un robot qui ne joue pas le CSS lit les deux. À sa place, la même
   chose dans la matière de Noël. */

/* Le prix d'UNE séance, au rythme du visiteur : six mois font 26 semaines,
   trois en font 13. Un calcul, pas une promesse : la ligne dit « tu viens
   3× par semaine », et c'est le visiteur qui change le rythme. */
const SEMAINES = { "noel-6": 26, "noel-3": 13 };
export const prixSeance = (o, n) => (o.prix / (SEMAINES[o.cle] * n)).toFixed(2).replace(".", ",");
const NOTES_TARIF = {
  "noel-6": "Six mois de cours illimités dans les cinq salles, en un seul paiement : ensuite, plus rien ne part de ton compte.",
  "noel-3": "Trois mois pour voir si le ring te va : tu paies une fois, il n’y a rien à résilier derrière.",
};

/** UNE CARTE DE NOËL dans une grille des tarifs : la silhouette des cartes
    du site, la matière du billet de nuit. Le prix en or, l'économie au
    tampon rouge, un talon perforé qui porte le bouton imposé et le numéro
    de série du billet. Et ce qu'aucune carte n'avait : le prix d'une
    séance, qui suit le rythme qu'on choisit (billet-noel.ts). */
export function carteTarifNoel(o, ou = "tarifs") { return nb(carteTarifNoelBrute(o, ou)); }
function carteTarifNoelBrute(o, ou) {
  const rythmes = [2, 3, 4, 5].map((n) =>
    `<button type="button" role="radio" aria-checked="${n === 3}" tabindex="${n === 3 ? 0 : -1}" data-rythme="${n}" data-seance="${prixSeance(o, n)}" aria-label="${n} séances par semaine">${n}×</button>`).join("");
  return `<div class="tarif tarif--noel bn-tarif${o.cle === "noel-6" ? " bn-tarif--roi" : ""}" id="tarif-${o.cle}" data-noel-seul data-reveal>`
    + `<span class="tarif__badge bn-tarif__badge"><span class="bn-etoile" aria-hidden="true"></span>Offre de Noël</span>`
    + `<span class="bn-tampon bn-tarif__j" data-noel-j aria-hidden="true">jusqu’au 31/12</span>`
    + `<span class="tarif__name bn-tarif__nom">${o.duree}</span>`
    + `<span class="tarif__price bn-tarif__prix">${prixNoel(o)}</span>`
    + ecoNoel(o)
    + `<p class="tarif__note bn-tarif__note">${NOTES_TARIF[o.cle]} ${INCLUS}.</p>`
    + `<div class="bn-seance"><span class="bn-seance__l">Tu viens</span><span class="bn-seance__r" role="radiogroup" aria-label="Séances par semaine">${rythmes}</span><span class="bn-seance__l">par semaine</span><output class="bn-seance__p" aria-live="polite"><b>${prixSeance(o, 3)} €</b> la séance</output></div>`
    + `<span class="bn-tarif__talon"><a class="bn-tarif__go" href="${lienNoel("grille", `${ou}-${o.cle}`)}" target="_blank" rel="noopener">${BOUTON_NOEL} <i aria-hidden="true">→</i></a><span class="billet__serie" aria-hidden="true">BCP · HIVER 26 · N° ${o.serie}</span></span>`
    + `</div>`;
}

/** La carte Comptant pendant Noël : ses trois et six mois sont au prix de
    Noël, elle ne garde donc que l'année. */
export const carteComptantNoel = (href) => nb(
  `<div class="tarif bn-tarif--an" id="tarif-comptant-noel" data-noel-seul data-reveal>`
  + `<span class="tarif__name">Comptant · 12 mois</span>`
  + `<span class="tarif__price">400€<small> l’année, réglée en une fois</small></span>`
  + `<p class="tarif__note">Trois ou six mois ? Jusqu’au 31 décembre, ils passent au prix de Noël : 99 € et 149 €, badge et inscription compris.</p>`
  + `<a class="btn btn--ghost tarif__cta" href="${href}" target="_blank" rel="noopener">Voir la formule à l’année</a>`
  + `</div>`);

/** Les cartes courantes qui s'effacent pendant Noël (le reste — enfants,
    baby boxe — ne vend pas la même chose et reste). */
export const TARIFS_HORS_NOEL = ["Étudiants", "Adulte", "Comptant"];

/** La grille pendant Noël : les deux cartes de nuit d'abord, puis la carte
    Comptant réduite à l'année (sauf sur les pages de discipline). */
export function cartesNoelGrille(ou, comptantHref = "") {
  if (!offreNoel()) return "";
  return OFFRES_NOEL.map((o) => carteTarifNoel(o, ou)).join("") + (comptantHref ? carteComptantNoel(comptantHref) : "");
}

/** Le bouton de Noël des blocs de fin : l'or du billet, l'étoile, le texte imposé. */
export const boutonNoel = (support, ou) =>
  `<a class="btn bn-go" data-noel-seul href="${lienNoel(support, ou)}" target="_blank" rel="noopener"><span class="bn-etoile" aria-hidden="true"></span>${BOUTON_NOEL} <i aria-hidden="true">→</i></a>`;

/* LES PHRASES DE VENTE, PAGE PAR PAGE. Chaque phrase qui vendait 36,99 € /
   44,99 € reçoit sa sœur de Noël, écrite pour SA page : aucune suite de
   sept mots ne passe d'une page à l'autre.
     [page, morceau exact du HTML, phrase de Noël, mode]
   « remplace » : la phrase courante se cache pendant Noël, celle de Noël
   prend sa place (même balise, mêmes styles).
   « devant » / « apres » : la phrase de Noël s'ajoute ; la courante reste
   (une réponse de FAQ dit aussi ce qui reprend le 1er janvier). */
export const PHRASES_NOEL = [
  ["home", "L’étudiant paie 36,99 € sur présentation de sa carte",
    "Six mois ou trois, toutes les disciplines des cinq salles, le badge et l’inscription compris. L’offre tombe le 31 décembre à minuit.", "remplace"],
  ["home", "Première fois ? Compte <strong>36,99 €",
    "Première fois ? Jusqu’au 31 décembre, compte <strong>149 € pour six mois ou 99 € pour trois</strong>, réglés en une seule fois, badge d’accès et frais d’inscription compris : rien n’est prélevé ensuite.", "remplace"],
  ["home", "Sans engagement, il coûte 36,99 €",
    "Jusqu’au 31 décembre, deux offres de Noël passent devant : 149 € les six mois, 99 € les trois, badge et inscription compris.", "devant"],
  ["home", "<strong>36,99 €</strong> avec ta carte étudiante",
    "Six mois à 149 €, trois mois à 99 €, badge et inscription compris : ta place se prend avant le 31 décembre à minuit.", "remplace"],
  ["tarifs", "L’abonnement sans engagement : 36,99 €",
    "Jusqu’au 31 décembre, celle de Noël : 149 € pour six mois ou 99 € pour trois, payés une fois, badge compris.", "devant"],
  ["premiere-seance", "Après l’essai, l’abonnement se prend sans engagement",
    "Après l’essai, l’offre de Noël court jusqu’au 31 décembre : <strong>149 € pour six mois</strong>, <strong>99 € pour trois</strong>, badge et inscription compris, en un seul paiement.", "remplace"],
  ["activites", "Un seul abonnement ouvre les neuf : 36,99 €",
    "Les neuf tiennent dans la même offre de Noël : 149 € les six mois ou 99 € les trois, jusqu’au 31 décembre.", "remplace"],
  ["club-de-boxe-portet", "Sans engagement, toutes les 4 semaines : 36,99 €",
    "Jusqu’au 31 décembre, l’offre de Noël ouvre six mois de cours pour 149 € ou trois pour 99 €, badge et inscription compris.", "devant"],
  ["club-de-boxe-portet", "36,99 € en étudiant, 44,99 € en adulte, toutes les 4 semaines et sans engagement. Apporte",
    "Jusqu’au 31 décembre, 149 € ouvrent six mois de cours au 61 route d’Espagne, et 99 € en ouvrent trois. Apporte une tenue de sport : le reste, l’équipe s’en charge.", "remplace"],
  ["about", "sans engagement (36,99 € toutes les 4 semaines en étudiant",
    "Jusqu’au 31 décembre, les cinq salles s’ouvrent aussi avec l’offre de Noël : 149 € pour six mois, 99 € pour trois.", "apres"],
];
/* Sur les neuf pages de discipline, la ligne « Tarifs » de la fiche pratique. */
export const TARIFS_DD_NOEL = nb(
  "Offres de Noël, jusqu’au 31/12 : 6 mois 149 € au lieu de 250 € · 3 mois 99 € au lieu de 150 € · badge et frais d’inscription inclus. <a href=\"/tarifs/#tarif-noel-6\">Les deux offres →</a>");
