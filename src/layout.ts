import { NAV, PIED_INFOS, SITE, PREVIEW } from "./data";
import PROCHES from "./proches.json";
import CONSEILS from "./conseils-liens.json";
import { PAGES_DISCIPLINES } from "./liens-disciplines";
import { navNoel } from "./noel.mjs";
import { punch, tick, whoosh, setSound, soundOn } from "./audio";

const svgArrow = `<svg class="arrow" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const svgExt = `<svg class="ext" width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M5 11L11 5M11 5H6M11 5V10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SHOP = "https://boutique.boxingcenter.fr/?utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026";
const GROUP = "https://boxingcenter.fr/";
/* Les deux abonnements sans engagement — toujours dans cet ordre : Étudiant, puis Adulte. */
const INSCRIPTION_ETUDIANT = "https://boutique.boxingcenter.fr/inscription?product=etudiants-4-semaines&utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026";
const INSCRIPTION_ADULTE = "https://boutique.boxingcenter.fr/inscription?product=44-99-4-semaines&utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026";
const PRELEVEMENT = "https://boutique.boxingcenter.fr/abonnements?utm_source=boxing-center-portet.fr&utm_medium=lien&utm_campaign=noel-2026#prelevement";
/* 36 en grand, €99 en petit ; le nom accessible donne le montant exact. */
const boutonsAbonnements = () =>
  `<a class="btn btn--saison" href="${INSCRIPTION_ETUDIANT}" target="_blank" rel="noopener" aria-label="Abonnement étudiant, 36,99 € toutes les 4 semaines, carte étudiante requise">Étudiant · 36<small>€99</small> ${svgArrow}</a>`
  + `<a class="btn btn--saison" href="${INSCRIPTION_ADULTE}" target="_blank" rel="noopener" aria-label="Abonnement adulte, 44,99 € toutes les 4 semaines">Adulte · 44<small>€99</small> ${svgArrow}</a>`;

function navMarkup(path: string) {
  const links = NAV.filter((n) => (n as any).top !== false).map((n) => {
    const current = n.href === path ? ' aria-current="page"' : "";
    return `<a href="${n.href}"${current}>${n.label}</a>`;
  }).join("");

  return `
  <nav class="nav" id="nav" translate="no">
    <div class="nav__inner">
      <a class="brand" href="/" aria-label="Boxing Center Portet — accueil">
        <span class="dot"></span>
        <img class="brand__logo" src="/logo-nav.png" alt="Boxing Center" width="150" height="71" />
        <span class="brand__loc">Portet</span>
      </a>
      <div class="nav__links">${navNoel("barre")}${links}</div>
      <div class="nav__right">
        <a class="nav__ext" href="${GROUP}" target="_blank" rel="noopener" title="Site du groupe Boxing Center">Le groupe ${svgExt}</a>
        <a class="nav__ext" href="${SHOP}" target="_blank" rel="noopener" title="Boutique Boxing Center">Boutique ${svgExt}</a>
        <button class="icon-btn sound-toggle" id="sound" aria-label="Activer le son" title="Son">
          <span class="bars"><i></i><i></i><i></i></span>
        </button>
        <!-- Le bouton TOUJOURS visible : un seul clic permanent pour deux
             abonnements, il ouvre la liste des formules sans engagement de la
             boutique, où l'étudiant et l'adulte se choisissent côte à côte. -->
        ${navNoel("pilule")}
        <a class="btn btn--saison" href="${PRELEVEMENT}" target="_blank" rel="noopener" aria-label="Abonnements sans engagement : étudiant 36,99 €, adulte 44,99 € toutes les 4 semaines"><span class="long">Sans engagement · </span>36<small>€99</small> / 44<small>€99</small> ${svgArrow}</a>
        <button class="icon-btn nav__burger" id="burger" aria-label="Menu" aria-expanded="false">
          <svg width="20" height="20" viewBox="0 0 20 20"><path d="M3 6h14M3 14h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        </button>
      </div>
    </div>
  </nav>
  <div class="menu" id="menu" translate="no" data-lenis-prevent>
    <div class="menu__head">
      <a href="/" class="menu__logo-link" aria-label="Boxing Center Portet — accueil">
        <img class="menu__logo" src="/logo-nav.png" alt="Boxing Center Portet" width="150" height="71" />
      </a>
      <button class="icon-btn menu__close" id="menu-close" aria-label="Fermer le menu">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    </div>
    <nav class="menu__nav">${NAV.map((n) => `<a href="${n.href}">${n.label}</a>`).join("")}</nav>
    <div class="menu__foot">
      <a class="menu__ext" href="${GROUP}" target="_blank" rel="noopener">Le groupe Boxing Center ${svgExt}</a>
      <a class="menu__ext" href="${SHOP}" target="_blank" rel="noopener">Boutique ${svgExt}</a>
      <!-- Le menu plein écran est le passage obligé du téléphone : qui cherche
           une page l'ouvre. Les deux abonnements y sont, dans leur or, chacun
           sur sa page d'inscription. À Noël, l'offre de Noël passe devant. -->
      ${navNoel("menu")}${boutonsAbonnements()}
    </div>
  </div>`;
}

function footerMarkup() {
  const a = SITE.address;
  return `
  <footer class="footer">
    <div class="wrap">
      <div class="footer__grid">
        <div>
          <div class="footer__big">Prêt à<br>monter sur<br>le ring ?</div>
          <!-- Les deux abonnements sans engagement, Étudiant d'abord, chacun
               mène à sa page d'inscription sur la boutique. -->
          <div style="display:flex;flex-wrap:wrap;gap:.7rem">
            ${navNoel("pied")}${boutonsAbonnements()}
          </div>
          <p class="muted" style="margin-top:.7rem;font-size:.82rem" data-hors-noel>Toutes les 4 semaines, tu arrêtes quand tu veux. Le tarif étudiant se prend avec ta carte étudiante.</p>
          <p class="muted bn-phrase" style="margin-top:.7rem;font-size:.82rem" data-noel-seul>Jusqu’au 31 décembre, six mois à 149 € ou trois à 99 €, réglés une fois, badge compris.</p>
          <p class="muted" style="margin-top:1rem;font-size:.92rem">Jamais mis de gants ? <a href="/premiere-seance/" style="color:var(--accent)">Ce qui se passe la première fois.</a></p>
        </div>
        <div>
          <h4>Le club</h4>
          ${NAV.slice(1).map((n) => `<a href="${n.href}">${n.label}</a>`).join("")}
        </div>
        <div>
          <h4>Disciplines</h4>
          ${PAGES_DISCIPLINES.map((p) => `<a href="/activites/${p.slug}/">${p.nom}</a>`).join("")}
          <!-- Les conseils, un par un (12/10) : le même pied que celui cuit par vite.config.ts. -->
          <h4 class="footer__suite">Conseils matériel</h4>
          ${CONSEILS.map((c) => `<a href="/conseils/${c.slug}/">${c.pied}</a>`).join("")}
        </div>
        <div>
          <h4>Contact</h4>
          <a href="https://maps.google.com/?q=${encodeURIComponent(a.street + " " + a.zip + " " + a.city)}" target="_blank" rel="noopener">${a.street}<br>${a.zip} ${a.city}</a>
          <a href="tel:${SITE.phoneHref}">${SITE.phone}</a>
          <a href="mailto:${SITE.email}">${SITE.email}</a>
          <p class="muted" style="margin-top:.6rem">${SITE.hours}</p>
        </div>
      </div>
      <!-- LES SITES DE PROXIMITÉ (Eddy, 19/09 : oui) — le réseau, ville par ville. Liens suivis. -->
      <p class="footer__proches">Boxing Center près de chez toi : ${PROCHES.map((p) => `<a href="${p.url}" target="_blank" rel="noopener">${p.ville}</a>`).join(" · ")}</p>
      <div class="footer__bottom">
        <span>© ${new Date().getFullYear()} ${SITE.name} · Groupe ${SITE.group} depuis ${SITE.since}</span>
        <nav class="footer__infos" aria-label="Informations sur le site">${PIED_INFOS.map((n) => `<a href="${n.href}">${n.label}</a>`).join("")}</nav>
        <span class="fed">${SITE.federations.map((f) => `<span>${f}</span>`).join("")}</span>
      </div>
    </div>
  </footer>`;
}

export function mountLayout() {
  const path = location.pathname.replace(/index\.html$/, "") || "/";
  const nav = document.getElementById("site-nav");
  const foot = document.getElementById("site-footer");
  if (nav) nav.outerHTML = navMarkup(path);
  if (foot) foot.outerHTML = footerMarkup();

  if (!document.getElementById("curtain")) {
    const c = document.createElement("div");
    c.className = "curtain";
    c.id = "curtain";
    c.setAttribute("aria-hidden", "true");
    document.body.appendChild(c);
  }
  if (!document.querySelector(".grain")) {
    const g = document.createElement("div");
    g.className = "grain";
    g.setAttribute("aria-hidden", "true");
    document.body.appendChild(g);
  }
  // backoffice draft preview — make it unmistakable that this isn’t the live site
  if (PREVIEW && !document.querySelector(".preview-banner")) {
    const b = document.createElement("div");
    b.className = "preview-banner";
    b.setAttribute("role", "status");
    b.innerHTML = `<strong>Aperçu</strong> — modifications non publiées. <span>Ferme cet onglet pour revenir au vrai site.</span>`;
    document.body.appendChild(b);
  }
  // le bandeau du stage enfants des vacances se retire de lui-même une fois le stage passé
  if (Date.now() > Date.parse("2026-10-31T18:00:00+01:00")) {
    document.querySelectorAll("[data-stage-vacances]").forEach((el) => el.remove());
  }
  // fight scorecard HUD (home only — it tracks rounds)
  if (document.body.dataset.page === "home" && !document.getElementById("hud")) {
    const hud = document.createElement("aside");
    hud.id = "hud";
    hud.className = "hud hud--hidden";
    hud.setAttribute("aria-hidden", "true");
    hud.innerHTML =
      '<span class="hud__round">00</span><span class="hud__slash">/06</span>' +
      '<span class="hud__name"></span>' +
      '<div class="hud__ticks">' +
      Array.from({ length: 6 }, () => "<i></i>").join("") +
      "</div>";
    document.body.appendChild(hud);
  }

  // mobile menu
  const burger = document.getElementById("burger");
  const menu = document.getElementById("menu");
  burger?.addEventListener("click", () => {
    const open = menu?.classList.toggle("open");
    burger.setAttribute("aria-expanded", String(!!open));
    whoosh();
  });
  menu?.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => menu.classList.remove("open"))
  );
  document.getElementById("menu-close")?.addEventListener("click", () => {
    menu?.classList.remove("open");
    burger?.setAttribute("aria-expanded", "false");
  });

  // sound toggle (mute / unmute — sound is ON by default after the enter gate)
  const sound = document.getElementById("sound");
  const syncSound = (on: boolean) => {
    sound?.classList.toggle("on", on);
    sound?.setAttribute("aria-label", on ? "Couper le son" : "Activer le son");
  };
  sound?.addEventListener("click", () => {
    const on = !soundOn();
    setSound(on);
    if (on) punch(); // confident thud confirms sound is live (bell is reserved for the final gong)
  });
  window.addEventListener("bcp-sound", (e) => syncSound(!!(e as CustomEvent).detail));
  syncSound(soundOn());

  // UI hover ticks
  document.querySelectorAll(".btn--primary, .nav__links a").forEach((el) =>
    el.addEventListener("mouseenter", () => tick())
  );
}
