/* =====================================================================
   NOËL À PORTET — LA VITRINE QUI NAÎT DU TALON (Eddy, 17/12 au soir).

   « the hook that's in top of the chatbot, needs to grow bigger and
   smaller […] the bigger version to literally be the images of the
   offers, one by one ». Le talon (la plaque, au-dessus du chat) grandit
   en vitrine : les deux images de la page de Noël de la boutique, une
   offre après l'autre, puis il redevient talon. Jamais pendant que le
   chat est ouvert : le chat se ferme, PUIS le talon grandit.

   · La vitrine part du coin du talon et y retourne : on voit l'objet
     changer de taille, pas une fenêtre de plus qui s'ouvre.
   · Chaque offre : l'image en 900 px, un zoom lent ; le prix barré qu'un
     trait rouge coupe et qui tombe ; le nouveau prix qui descend en or ;
     le tampon « −101 € » qui frappe la carte — et un tintement, si le
     son du site est ouvert. Deux traits en haut disent où l'on en est.
   · Survol ou focus : elle attend. La croix : plus de vitrine pour la
     visite. En mouvement réduit : des fondus, rien d'autre.
   ===================================================================== */
import { offreNoel, OFFRES_NOEL, lienNoel, compteNoel } from "./noel.mjs";

/* LES VISUELS DE LA CAMPAGNE (Eddy, 17/12 : « i was talking about these ») : les deux affiches
   réseaux sociaux de l'offre, maîtres 4K (4320 × 5400), ramenées à 720 et 1080 px de large, nettes.
   L'affiche dit tout (titre, prix, barré, économie, badge, 3x) : rien ne se pose dessus. */
const VUES: Record<string, { img: string; alt: string }> = {
  "noel-6": { img: "/noel/offres/noel-6-mois", alt: "Cette année, Noël monte sur le ring. 6 mois 149 € au lieu de 250 €, 101 € économisés, badge et frais d’inscription inclus, 3x sans frais via PayPal ou carte." },
  "noel-3": { img: "/noel/offres/noel-3-mois", alt: "Cette année, Noël monte sur le ring. 3 mois 99 € au lieu de 150 €, 51 € économisés, badge et frais d’inscription inclus, 3x sans frais via PayPal ou carte." },
};
const DUREE = 4300;   // une offre à l'écran
const PREMIER = 5000; // la première vitrine : 5 s après l'apparition du talon
const ENTRE = 20000;  // ensuite, 20 s de talon entre deux vitrines
const MAX = 4;        // quatre vitrines par page, pas plus
const CLE_OFF = "bcp-vitrine-off";

const muet = () => { try { return localStorage.getItem("bcp-muted") === "1"; } catch { return false; } };

export function monterVitrineNoel(plaque: HTMLElement): void {
  if (!offreNoel() || document.querySelector(".bn-vitrine")) return;
  try { if (sessionStorage.getItem(CLE_OFF)) return; } catch { /* rien */ }
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const v = document.createElement("aside");
  v.className = "bn-vitrine";
  v.setAttribute("aria-label", "Offres de Noël");
  v.setAttribute("data-noel-seul", "");
  v.innerHTML = `
    <div class="bn-vitrine__tete">
      <span class="bn-vitrine__barre" aria-hidden="true">${OFFRES_NOEL.map(() => "<i><b></b></i>").join("")}</span>
      <span class="bn-vitrine__j" data-noel-j aria-hidden="true">${compteNoel().court}</span>
    </div>
    <button class="bn-vitrine__x" type="button" aria-label="Fermer la vitrine des offres de Noël"><span aria-hidden="true">✕</span></button>
    ${OFFRES_NOEL.map((o, i) => {
      const vu = VUES[o.cle];
      return `<a class="bn-vitrine__o${i === 0 ? " is-la" : ""}" href="${lienNoel("vitrine", o.cle)}" target="_blank" rel="noopener"
        ${i === 0 ? "" : ' tabindex="-1" aria-hidden="true"'}>
        <span class="bn-vitrine__img"><img src="${vu.img}-720.webp" srcset="${vu.img}-720.webp 720w, ${vu.img}-1080.webp 1080w" sizes="(max-width: 600px) 66vw, 330px" width="1080" height="1350" alt="${vu.alt}" decoding="async" loading="lazy"></span>
        <span class="bn-vitrine__lueur" aria-hidden="true"></span>
      </a>`;
    }).join("")}`;
  v.style.setProperty("--bn-duree", `${DUREE}ms`);
  document.body.appendChild(v);

  const offres = [...v.querySelectorAll<HTMLElement>(".bn-vitrine__o")];
  const traits = [...v.querySelectorAll<HTMLElement>(".bn-vitrine__barre i")];
  let ouverte = false, eteinte = false, fois = 0, i = 0;
  let pas = 0, attente = 0, debut = 0, reste = DUREE, survol = false;

  const chatOuvert = () => !!document.querySelector(".bcp-chat.bcp-chat--open");
  const libre = () => !eteinte && !document.hidden && plaque.classList.contains("is-in") && !chatOuvert()
    && !document.querySelector("dialog[open], .menu.open") && !document.documentElement.classList.contains("gated");

  /* une offre : l'image, le prix qui tombe, le tampon qui frappe */
  const montrer = (k: number) => {
    offres.forEach((o, n) => {
      const oui = n === k;
      o.classList.toggle("is-la", oui);
      o.classList.remove("joue");
      if (oui) { o.removeAttribute("aria-hidden"); o.removeAttribute("tabindex"); }
      else { o.setAttribute("aria-hidden", "true"); o.tabIndex = -1; }
    });
    traits.forEach((t, n) => { t.classList.toggle("is-fait", n < k); t.classList.toggle("is-cours", n === k); t.classList.remove("is-pause"); });
    void offres[k].offsetWidth;
    offres[k].classList.add("joue");
    if (!reduit && !muet()) window.setTimeout(() => {
      if (ouverte && offres[k].classList.contains("is-la")) (window as unknown as { NoelSon?: { tinte?: (f: number) => void } }).NoelSon?.tinte?.(1568);
    }, 1180);
    debut = performance.now(); reste = DUREE;
    clearTimeout(pas); pas = window.setTimeout(suivant, reste);
  };
  const suivant = () => {
    if (!ouverte) return;
    if (!libre() && !survol) { fermer(); return; }
    i++;
    if (i >= offres.length) { fermer(); return; }
    montrer(i);
  };
  const ouvrir = () => {
    if (ouverte || !libre()) return;
    ouverte = true; fois++; i = 0;
    offres.forEach((o) => o.querySelector("img")?.removeAttribute("loading"));
    plaque.classList.add("bn-grandit");
    v.classList.add("is-ouverte");
    montrer(0);
  };
  function fermer(pourDeBon = false): void {
    clearTimeout(pas);
    if (ouverte) {
      ouverte = false;
      v.classList.remove("is-ouverte");
      plaque.classList.remove("bn-grandit");
      if (v.contains(document.activeElement)) (plaque.querySelector("a") as HTMLElement | null)?.focus();
    }
    if (pourDeBon) {
      eteinte = true; clearTimeout(attente);
      try { sessionStorage.setItem(CLE_OFF, "1"); } catch { /* rien */ }
      return;
    }
    clearTimeout(attente);
    if (fois < MAX) attente = window.setTimeout(essayer, ENTRE);
  }
  const essayer = () => {
    clearTimeout(attente);
    if (eteinte || fois >= MAX) return;
    if (libre()) ouvrir(); else attente = window.setTimeout(essayer, 2500);
  };

  /* survol, focus : la vitrine attend (le trait du haut s'arrête avec elle) */
  const tenir = () => {
    if (survol || !ouverte) return;
    survol = true; clearTimeout(pas);
    reste = Math.max(600, reste - (performance.now() - debut));
    traits[i]?.classList.add("is-pause");
  };
  const relacher = () => {
    if (!survol) return;
    survol = false;
    if (!ouverte) return;
    debut = performance.now();
    traits[i]?.classList.remove("is-pause");
    pas = window.setTimeout(suivant, reste);
  };
  if (!reduit && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    v.addEventListener("pointermove", (e) => {
      const r = v.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      v.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`); v.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
      v.style.setProperty("--lx", `${((x + .5) * 100).toFixed(1)}%`); v.style.setProperty("--ly", `${((y + .5) * 100).toFixed(1)}%`);
    });
    v.addEventListener("pointerleave", () => { v.style.removeProperty("--rx"); v.style.removeProperty("--ry"); });
  }
  v.addEventListener("pointerenter", tenir);
  v.addEventListener("pointerleave", relacher);
  v.addEventListener("focusin", tenir);
  v.addEventListener("focusout", (e) => { if (!v.contains(e.relatedTarget as Node | null)) relacher(); });
  v.querySelector(".bn-vitrine__x")!.addEventListener("click", () => fermer(true));
  v.addEventListener("keydown", (e) => { if (e.key === "Escape") fermer(true); });

  /* le talon disparaît (héros, pied de page, chat) : la vitrine se replie avec lui ;
     le chat se ferme : 2,5 s plus tard, le talon peut grandir */
  let etaitIn = plaque.classList.contains("is-in");
  new MutationObserver(() => {
    const est = plaque.classList.contains("is-in");
    if (!est && ouverte) fermer();
    if (est && !etaitIn && !ouverte && fois === 0) { clearTimeout(attente); attente = window.setTimeout(essayer, PREMIER); }
    etaitIn = est;
  }).observe(plaque, { attributes: true, attributeFilter: ["class"] });
  const chat = document.querySelector(".bcp-chat");
  if (chat) {
    let etaitOuvert = chatOuvert();
    new MutationObserver(() => {
      const o = chatOuvert();
      if (o && ouverte) fermer();
      if (!o && etaitOuvert && !eteinte && fois < MAX) { clearTimeout(attente); attente = window.setTimeout(essayer, 2500); }
      etaitOuvert = o;
    }).observe(chat, { attributes: true, attributeFilter: ["class"] });
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && ouverte) fermer(); });
  document.addEventListener("bcp:noel-fini", () => { fermer(true); v.remove(); }, { once: true });
  if (etaitIn) attente = window.setTimeout(essayer, PREMIER);
  /* les deux affiches se chargent avant la première vitrine : elle ne s'ouvre jamais sur un cadre vide */
  window.setTimeout(() => OFFRES_NOEL.forEach((o) => { const im = new Image(); im.decoding = "async"; im.src = `${VUES[o.cle].img}-720.webp`; }), 2500);
}
