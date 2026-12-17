/* =====================================================================
   NOËL À PORTET — ce qui vit dans le navigateur (src/noel.mjs fait foi).

   · LE BILLET QUI S'OUVRE. La plaque au-dessus du chat est le talon d'un
     billet. Une fois par 24 h, quand le visiteur a montré qu'il lit (45 %
     de la page, ou 12 s sur la page) ou qu'il s'apprête à partir (souris
     vers les onglets, sur ordinateur), le talon retrouve son billet : le
     billet de Noël entier s'ouvre DEPUIS la plaque. Jamais au premier
     affichage, jamais sur contact, planning, galerie et partenaires (leurs
     formulaires), confidentialité ou « à propos ».
     <dialog> + showModal() : la page devient inerte, Échap ferme, le focus
     reste dedans et revient où il était.
   · LES COMPTES DE JOURS des billets d'une page arrivée par la navigation
     douce (ses scripts en ligne ne jouent pas).
   · MINUIT LE 31 : la page ouverte s'éteint d'elle-même.
   ===================================================================== */
import { figerDefilement } from "./scroll";
import { offreNoel, NOEL_FIN, OFFRES_NOEL, BOUTON_NOEL, INCLUS, PAIEMENT, lienNoel, prixNoel, ecoNoel, compteNoel } from "./noel.mjs";

const CLE = "bcp-noel-billet";
/* Pages où rien ne s'ouvre tout seul : on y vient chercher une adresse, un
   horaire, un formulaire ou un texte. */
const CALMES = new Set(["contact", "plannings", "galerie", "partenaires", "privacy", "about"]);

const dejaVu = () => {
  try { return Date.now() - Number(localStorage.getItem(CLE) || 0) < 864e5; }
  catch { return true; /* sans mémoire, on ne peut pas promettre « une fois par jour » : on s'abstient */ }
};
const marquerVu = () => { try { localStorage.setItem(CLE, String(Date.now())); } catch { /* rien */ } };

/** Les comptes « J-17 » d'une page, au calendrier de Paris. */
export function comptesNoel(): void {
  if (!offreNoel()) return;
  const c = compteNoel().court;
  document.querySelectorAll<HTMLElement>("[data-noel-j]").forEach((e) => { e.textContent = c; });
}

/* l'échéancier 3x, aux vraies dates (public/noel/noel-saison.js) ; sans lui, la règle écrite */
const echeancier149 = (): string => {
  const f = (window as unknown as { NoelEcheancier?: (p: number) => string[] }).NoelEcheancier;
  return f ? f(149).join(", ") : "49,68 € aujourd’hui, puis 49,66 € à 30 et 60 jours";
};

function billetHTML(): string {
  const c = compteNoel();
  const offres = OFFRES_NOEL.map((o) => `<span class="bn-offre"><span class="bn-offre__d">${o.duree}</span>${prixNoel(o)}${ecoNoel(o)}</span>`).join("");
  return `
    <div class="bn-pop__billet">
      <button class="bn-pop__x" type="button" data-fermer aria-label="Fermer le billet de Noël"><span aria-hidden="true">✕</span></button>
      <div class="bn-pop__visuel"><img src="/noel/ring-sapin-1200.webp" width="1200" height="622" alt="" decoding="async" /></div>
      <div class="bn-pop__corps">
        <p class="bn-pop__sur"><span class="bn-etoile" aria-hidden="true"></span>Le billet de Noël <span class="bn-tampon bn-tampon--chrono" data-noel-chrono>${c.court}</span></p>
        <h2 class="bn-pop__titre" id="bn-pop-titre" data-moi="Prends ta place pour six mois, paie une fois." data-cadeau="Réserve-lui sa place pour six mois.">Prends ta place pour six mois, paie une fois.</h2>
        <div class="bn-pop__pour" role="radiogroup" aria-label="Pour qui ?">
          <button type="button" role="radio" aria-checked="true" data-pour="pour-moi">Pour moi</button>
          <button type="button" role="radio" aria-checked="false" data-pour="cadeau" tabindex="-1">À offrir</button>
        </div>
        <span class="bn-offres">${offres}</span>
        <p class="bn-pop__inclus">${INCLUS} · <span data-moi="aucun prélèvement ensuite." data-cadeau="le billet à son nom, son badge à l’accueil du 61 route d’Espagne.">aucun prélèvement ensuite.</span></p>
        <p class="bn-pop__3x">En 3x par carte, les 6 mois : ${echeancier149()}</p>
        <a class="bn-pop__go" href="${lienNoel("popup", "pour-moi")}" target="_blank" rel="noopener">${BOUTON_NOEL} <span aria-hidden="true">→</span></a>
        <p class="bn-pop__pied">${PAIEMENT}.</p>
        <p class="bn-pop__serie" aria-hidden="true">BCP · Portet · hiver 26 · N° 14900 / 9900</p>
      </div>
    </div>`;
}

function ouvrir(plaque: HTMLElement | null): void {
  if (document.querySelector("dialog.bn-pop")) return;
  const d = document.createElement("dialog");
  d.className = "bn-pop";
  d.setAttribute("data-lenis-prevent", "");
  d.setAttribute("aria-labelledby", "bn-pop-titre");
  d.setAttribute("aria-modal", "true");
  d.innerHTML = billetHTML();
  document.body.appendChild(d);
  const billet = d.querySelector<HTMLElement>(".bn-pop__billet")!;
  const go = d.querySelector<HTMLAnchorElement>(".bn-pop__go")!;

  const choisir = (pour: string) => {
    d.querySelectorAll<HTMLElement>("[data-pour]").forEach((b) => {
      const oui = b.dataset.pour === pour;
      b.setAttribute("aria-checked", String(oui));
      b.tabIndex = oui ? 0 : -1;
    });
    d.querySelectorAll<HTMLElement>("[data-cadeau]").forEach((el) => {
      el.textContent = el.getAttribute(pour === "cadeau" ? "data-cadeau" : "data-moi");
    });
    go.href = lienNoel("popup", pour);
  };
  d.querySelectorAll<HTMLElement>("[data-pour]").forEach((b) => b.addEventListener("click", () => choisir(b.dataset.pour!)));
  d.querySelector(".bn-pop__pour")!.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (k !== "ArrowLeft" && k !== "ArrowRight" && k !== "ArrowUp" && k !== "ArrowDown") return;
    const autre = d.querySelector<HTMLElement>('[data-pour][aria-checked="false"]')!;
    choisir(autre.dataset.pour!); autre.focus(); e.preventDefault();
  });

  const fermer = () => { if (d.open) d.close(); };
  d.querySelector("[data-fermer]")!.addEventListener("click", fermer);
  d.addEventListener("click", (e) => { if (e.target === d) fermer(); }); /* clic sur le voile */
  d.addEventListener("close", () => {
    figerDefilement(false);
    plaque?.classList.remove("bn-cachee");
    setTimeout(() => d.remove(), 300);
  });

  /* L'assistant ne se présente plus pendant cette visite : un seul appel à la fois. */
  try { sessionStorage.setItem("bcp-chat-auto", "1"); } catch { /* rien */ }
  marquerVu();
  figerDefilement(true);
  d.showModal();
  d.querySelector<HTMLElement>('[data-pour="pour-moi"]')?.focus();

  /* LE TALON RETROUVE SON BILLET : le billet part du rectangle de la plaque
     (mêmes coins, même endroit), puis prend sa place. Sans plaque visible,
     ou en mouvement réduit, il apparaît simplement. */
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const r0 = plaque && plaque.classList.contains("is-in") ? plaque.getBoundingClientRect() : null;
  if (r0 && !reduit) {
    const r1 = billet.getBoundingClientRect();
    billet.style.transformOrigin = "0 0";
    billet.style.transition = "none";
    billet.style.transform = `translate(${r0.left - r1.left}px, ${r0.top - r1.top}px) scale(${r0.width / r1.width}, ${r0.height / r1.height})`;
    billet.style.opacity = ".35";
    plaque!.classList.add("bn-cachee");
    void billet.offsetWidth;
    billet.style.transition = "";
    billet.style.transform = "";
    billet.style.opacity = "";
  }
}

/* ======================= LE DÉCLENCHEMENT, PAGE PAR PAGE =======================
   Réarmé à chaque page (la navigation douce ne recharge rien) : 12 s sur
   CETTE page, ou 45 % de CETTE page. La sortie se guette une fois. */
let fait = false;
let minuterie = 0;
let auDefilement: (() => void) | null = null;

const occupe = () =>
  !!document.querySelector(".menu.open, .bcp-chat--open, .bcp-chat__amorce, dialog[open]") ||
  document.documentElement.classList.contains("gated") ||
  (document.activeElement instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));

const pageCalme = () => CALMES.has(document.body.dataset.page || "") || !!document.querySelector("#page form");

function declencher(): void {
  if (fait || !offreNoel() || pageCalme() || dejaVu() || occupe()) return;
  fait = true;
  clearTimeout(minuterie);
  if (auDefilement) removeEventListener("scroll", auDefilement);
  ouvrir(document.querySelector<HTMLElement>(".plaque"));
}

export function armerBilletNoel(): void {
  clearTimeout(minuterie);
  if (auDefilement) removeEventListener("scroll", auDefilement);
  if (fait || !offreNoel() || dejaVu() || typeof HTMLDialogElement !== "function" || pageCalme()) return;
  auDefilement = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    if (h > 0 && scrollY / h >= 0.45) declencher();
  };
  minuterie = window.setTimeout(declencher, 12000);
  addEventListener("scroll", auDefilement, { passive: true });
}

/* LE PRIX D'UNE SÉANCE (cartes de Noël de la grille, src/noel.mjs) : on
   choisit son rythme, le prix d'une séance suit. Un seul écouteur pour tout
   le site (la navigation douce remplace les cartes, pas le document). */
function choisirRythme(b: HTMLElement): void {
  const g = b.closest(".bn-seance");
  if (!g) return;
  g.querySelectorAll<HTMLElement>("[data-rythme]").forEach((x) => {
    const oui = x === b;
    x.setAttribute("aria-checked", String(oui));
    x.tabIndex = oui ? 0 : -1;
  });
  const p = g.querySelector<HTMLElement>(".bn-seance__p b");
  if (p) { p.textContent = `${b.dataset.seance} €`; p.classList.remove("is-neuf"); void p.offsetWidth; p.classList.add("is-neuf"); }
}
document.addEventListener("click", (e) => {
  const b = (e.target as Element | null)?.closest?.("[data-rythme]") as HTMLElement | null;
  if (b) choisirRythme(b);
});
document.addEventListener("keydown", (e) => {
  const b = (e.target as Element | null)?.closest?.("[data-rythme]") as HTMLElement | null;
  if (!b || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
  const tous = [...(b.parentElement?.querySelectorAll<HTMLElement>("[data-rythme]") || [])];
  const i = tous.indexOf(b) + (/Right|Down/.test(e.key) ? 1 : -1);
  const n = tous[(i + tous.length) % tous.length];
  choisirRythme(n); n.focus(); e.preventDefault();
});

/** Une fois, au démarrage : la sortie (ordinateur), et minuit le 31. */
export function monterNoel(): void {
  if (!offreNoel()) {
    document.documentElement.removeAttribute("data-noel");
    return;
  }
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.addEventListener("mouseout", (e) => { if (!e.relatedTarget && e.clientY <= 0) declencher(); });
  }
  const reste = Date.parse(NOEL_FIN) - Date.now();
  if (reste < 2 ** 31 - 1) window.setTimeout(() => {
    document.documentElement.removeAttribute("data-noel");
    document.documentElement.setAttribute("data-noel-fini", "");
    document.querySelector("dialog.bn-pop")?.remove();
    document.dispatchEvent(new CustomEvent("bcp:noel-fini"));
  }, reste + 1000);
}
