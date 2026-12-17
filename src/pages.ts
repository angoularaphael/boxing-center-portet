import { ouvreCarte, fermeCarte, voirCarte, ancreTarif } from "./liens-disciplines";
import { prixHtml } from "./prix.mjs";
import { cartesNoelGrille, TARIFS_HORS_NOEL } from "./noel.mjs";
import { DISCIPLINES, TARIFS, PLANNING, PLANNING_MMA, PLANNING_FITNESS, SITE, NETWORK_SALLES } from "./data";
import { submitLead } from "./chatbot/api";
import { optUrl } from "./img";

const el = (id: string) => document.getElementById(id);

/* ---------- Formulaire partenaires (Inlett) ----------
   Contrat du service (eam-inlet.vercel.app/docs) : GET /api/challenge →
   résoudre la preuve de travail (sha256("challenge:nonce") commençant par
   N zéros) → POST /api/submit/{FORM_ID} avec les champs + pow_* + _gotcha
   (pot de miel, vide pour un humain). Coût humain : un clignement d'œil. */
const INLETT_URL = "https://eam-inlet.vercel.app";
const INLETT_FORM_ID = "01fbfbdc-2eef-4a06-81b9-cbf38f4650c1";

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function solvePow(challenge: string, difficulty: number): Promise<string> {
  const prefix = "0".repeat(difficulty);
  for (let nonce = 0; ; nonce++) {
    if ((await sha256Hex(`${challenge}:${nonce}`)).startsWith(prefix)) return String(nonce);
    if (nonce % 2000 === 1999) await new Promise((r) => setTimeout(r)); // ne fige jamais l’UI
  }
}
function initPartnerForm() {
  const form = document.getElementById("partner-form") as HTMLFormElement | null;
  const status = document.getElementById("pform-status");
  if (!form || !status) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const btn = form.querySelector<HTMLButtonElement>(".pform__submit");
    if (btn) btn.disabled = true;
    status.textContent = "Envoi en cours…";
    try {
      const ch = await (await fetch(`${INLETT_URL}/api/challenge`)).json();
      const nonce = await solvePow(ch.challenge, ch.difficulty);
      const fd = new FormData(form);
      const payload: Record<string, string> = { _lang: "fr" };
      fd.forEach((v, k) => (payload[k] = String(v)));
      payload.pow_challenge = ch.challenge;
      payload.pow_timestamp = String(ch.timestamp);
      payload.pow_nonce = nonce;
      const r = await fetch(`${INLETT_URL}/api/submit/${INLETT_FORM_ID}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j as any).error || "envoi refusé");
      // même base que les contacts du chatbot : TOUT formulaire y verse son lead
      submitLead({
        event: "partenaire_form",
        name: payload.name || "", email: payload.email || "", phone: payload.phone || "",
        salle: "Portet", organisation: payload.organisation || "",
        type: payload.type || "", message: (payload.message || "").slice(0, 500),
      }).catch(() => { /* Inlett a déjà la demande — jamais bloquant */ });
      form.reset();
      status.textContent = "C’est envoyé ! On vous répond très vite — merci pour votre confiance. 🥊";
    } catch {
      status.textContent = "L’envoi n’est pas passé. Réessayez dans un instant, ou appelez-nous au 09 56 65 37 82.";
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}
export function renderPage(page: string | undefined) {
  if (page === "activites") {
    const g = el("act-grid");
    if (g)
      g.innerHTML = DISCIPLINES.map(
        (d) => `
        <${ouvreCarte(d.name)} class="disc disc--img" data-reveal style="--disc-img:url('${optUrl(d.img, 960, "2:1")}')">
          <div class="disc__media" aria-hidden="true"></div>
          <div class="disc__top"><span class="disc__key">${d.key}</span><span class="disc__tag">${d.tag}</span></div>
          <div><h3 class="disc__name">${d.name}</h3><p class="disc__desc">${d.desc}</p>${voirCarte(d.name, "disc__go")}</div>
        </${fermeCarte(d.name)}>`
      ).join("");
  }

  if (page === "tarifs") {
    const g = el("tarifs-grid");
    if (g)
      g.innerHTML = cartesNoelGrille("tarifs", (TARIFS as any[]).find((t) => t.name === "Comptant")?.href || "") + TARIFS.map(
        (t: any) => `
        <div class="tarif ${t.feature ? "tarif--feature" : ""}" id="${ancreTarif(t.name)}"${TARIFS_HORS_NOEL.includes(t.name) ? " data-hors-noel" : ""} data-reveal>
          ${t.badge ? `<span class="tarif__badge">${t.badge}</span>` : t.feature ? '<span class="tarif__badge">Le plus choisi</span>' : ""}
          <span class="tarif__name">${t.name}</span>
          <span class="tarif__price">${prixHtml(t.price)}<small> ${t.unit}</small></span>
          <p class="tarif__note">${t.note}</p>
          ${t.href ? `<a class="btn ${t.feature ? "btn--primary" : "btn--ghost"} tarif__cta" href="${t.href}" target="_blank" rel="noopener">${t.cta || "Je choisis cette formule"}</a>` : ""}
        </div>`
      ).join("");
  }

  if (page === "plannings") {
    /* Couleur par DISCIPLINE (jamais par coach) — demande du coach : savoir
       quel sport a lieu quel jour d'un coup d'oeil. */
    const famOf = (n: string) => {
      const s = n.toLowerCase();
      if (/comp[ée]ti|amateur|pros/.test(s)) return "pros";
      if (/baby/.test(s)) return "baby";
      if (/[ée]ducative/.test(s)) return "edu";
      if (/lady/.test(s)) return "lady";
      if (/pr[ée]pa|physique/.test(s)) return "prepa";
      if (/sparring|open mat/.test(s)) return "sparring";
      if (/kick/.test(s)) return "kick";
      if (/mma/.test(s)) return "mma";
      if (/grappling|jjb|jiu/.test(s)) return "grappling";
      if (/fran[çc]aise/.test(s)) return "francaise";
      if (/anglaise|boxe/.test(s)) return "anglaise";
      return "autre";
    };
    const FAM_LABELS: Record<string, string> = {
      anglaise: "Boxe Anglaise", pros: "Compétition", edu: "Boxe Éducative",
      baby: "Baby Boxe", lady: "Lady", prepa: "Prépa Physique", sparring: "Sparring",
      kick: "Kick-Boxing", mma: "MMA", grappling: "Grappling", francaise: "Boxe Française",
    };
    const paint = (id: string, days: typeof PLANNING) => {
      const g = el(id);
      if (!g || !days.length) return;
      const fams: string[] = [];
      const seen = new Set<string>();
      days.forEach((col) => col.items.forEach(([, name]) => {
        const f = famOf(name);
        if (!seen.has(f) && FAM_LABELS[f]) { seen.add(f); fams.push(f); }
      }));
      g.innerHTML = `<div class="plan-legend" aria-hidden="true">${fams
        .map((f) => `<span class="plan-legend__item plan--${f}"><i></i>${FAM_LABELS[f]}</span>`)
        .join("")}</div>` + days.map(
        (col) => `
        <div class="plan-col">
          <h3 class="plan-col__day">${col.day}</h3>
          ${col.items
            .map(
              ([time, name]) =>
                `<div class="plan-slot plan--${famOf(name)}"><span class="plan-slot__t">${time}</span><span class="plan-slot__n">${name}</span></div>`
            )
            .join("")}
        </div>`
      ).join("");
    };
    paint("planning-grid", PLANNING);
    paint("planning-mma-grid", PLANNING_MMA);
    paint("planning-fitness-grid", PLANNING_FITNESS);
    /* le planning en direct (maintenant.ts) — le module arrive après ce bloc, donc après TOUTES les grilles peintes */
    import("./maintenant").then((m) => m.demarrerPlanningVivant()).catch(() => {});

    /* TROIS SALLES, UNE À LA FOIS. Trois affiches et trois grilles empilées, c'est
       un long défilement sur téléphone pour trouver la sienne. Les deux sélecteurs
       (affiches, grilles) restent synchronisés et l'adresse garde la salle choisie
       (#mma). Sans JavaScript, tout reste visible (noscript de la page). */
    const SALLES = ["boxe", "mma", "fitness"];
    const choisirSalle = (salle: string, garder = true) => {
      document.querySelectorAll<HTMLElement>("[data-salle]").forEach((n) => {
        const on = n.dataset.salle === salle;
        n.classList.toggle("is-on", on);
        if (n.getAttribute("role") === "tab") {
          n.setAttribute("aria-selected", String(on));
          n.tabIndex = on ? 0 : -1;
        }
      });
      document.querySelectorAll<HTMLElement>(".salles-onglets").forEach((l) => l.style.setProperty("--salle-i", String(SALLES.indexOf(salle))));
      if (garder) history.replaceState(history.state, "", `#${salle}`);
      /* la page a changé de hauteur : les déclencheurs du défilement se recalent */
      window.dispatchEvent(new Event("resize"));
    };
    document.querySelectorAll<HTMLElement>(".salles-onglet").forEach((b) => {
      b.addEventListener("click", () => choisirSalle(b.dataset.salle as string));
      b.addEventListener("keydown", (e) => {
        const pas = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!pas) return;
        e.preventDefault();
        const voisine = SALLES[(SALLES.indexOf(b.dataset.salle as string) + pas + SALLES.length) % SALLES.length];
        choisirSalle(voisine);
        b.parentElement?.querySelector<HTMLElement>(`[data-salle="${voisine}"]`)?.focus();
      });
    });
    const demandee = location.hash.slice(1);
    if (SALLES.includes(demandee)) choisirSalle(demandee, false);
    /* les deux autres affiches se chargent dès que la page a fini : le changement de salle est instantané */
    const prechauffer = () => document.querySelectorAll<HTMLImageElement>(".planning-affiche img[loading=lazy]").forEach((i) => { i.loading = "eager"; });
    if ("requestIdleCallback" in window) requestIdleCallback(prechauffer, { timeout: 2500 });
    else window.setTimeout(prechauffer, 1500);
  }

  // /coachs/ is a WebGL "forge" sequence (see src/three/forge.ts) — no grid to render.

  if (page === "partenaires") initPartnerForm();


  if (page === "salles") {
    // Slider « Le terrain » : flèches ← → sur la piste scroll-snap.
    // Le snap mandatory casse les défilements programmés (Chromium les
    // renvoie au point de départ) → on coupe le snap le temps d’un tween
    // rAF vers la diapo cible, puis on le rétablit. Le doigt garde le snap.
    const track = el("terrain-track");
    if (track) {
      const slides = Array.from(track.querySelectorAll<HTMLElement>(".terrain__slide"));
      const go = (dir: number) => {
        if (!slides.length) return;
        const tr = track.getBoundingClientRect();
        let idx = 0, best = Infinity;
        slides.forEach((s, i) => {
          const d = Math.abs(s.getBoundingClientRect().left + s.offsetWidth / 2 - (tr.left + tr.width / 2));
          if (d < best) { best = d; idx = i; }
        });
        const next = slides[Math.min(slides.length - 1, Math.max(0, idx + dir))];
        const nr = next.getBoundingClientRect();
        const target = track.scrollLeft + (nr.left - tr.left) - (tr.width - nr.width) / 2;
        track.style.scrollSnapType = "none";
        const from = track.scrollLeft, delta = target - from, t0 = performance.now();
        const ease = (t: number) => 1 - Math.pow(1 - t, 3);
        const tick = (now: number) => {
          const k = Math.min(1, (now - t0) / 380);
          track.scrollLeft = from + delta * ease(k);
          if (k < 1) requestAnimationFrame(tick);
          else track.style.scrollSnapType = "";
        };
        requestAnimationFrame(tick);
      };
      document.querySelector(".terrain__prev")?.addEventListener("click", () => go(-1));
      document.querySelector(".terrain__next")?.addEventListener("click", () => go(1));
    }

    const g = el("specs");
    if (g)
      g.innerHTML = SITE.surfaces
        .map((s) => `<div class="spec"><span class="spec__l">${s.label}</span><span class="spec__v">${s.value}</span></div>`)
        .join("");

    const net = el("network-grid");
    if (net) {
      net.innerHTML = NETWORK_SALLES.filter(s => s.id !== "portet").map(
        (s) => `
        <article class="network-card" data-reveal>
          <h3 class="network-card__name"><a href="${s.site}" target="_blank" rel="noopener">${s.name}</a></h3>
          <p class="network-card__address">${s.address}</p>
          <div class="network-card__meta">
            <a class="network-card__phone" href="tel:${s.phoneHref}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
              ${s.phone}
            </a>
            <a class="network-card__maps" href="${s.mapsUrl}" target="_blank" rel="noopener">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              Voir sur Google Maps
            </a>
            <a class="network-card__maps network-card__site" href="${s.site}" target="_blank" rel="noopener">Le site du club ↗</a>
          </div>
          <div class="network-card__features">
            ${s.features.map((f) => `<span class="network-card__tag">${f}</span>`).join("")}
          </div>
        </article>`
      ).join("");
    }
  }
}
