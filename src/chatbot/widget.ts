/**
 * Assistant du Boxing Center Portet — conversationnel, IA d’abord.
 *
 * Philosophie (≠ formulaire) : dès le premier message, on RÉPOND. Le bot
 * comprend le langage naturel (via /api/chat, grounded), répond à toute
 * question sur le club ou une salle sœur, et capte AU VOL les coordonnées
 * (prénom, email, téléphone, salle) quand le visiteur les donne — sans
 * jamais l’interroger de force. Chaque coordonnée récupérée part vers le
 * CRM (submitLead) pour nourrir la liste de contacts.
 */
import { submitLead, askAi } from "./api";
import { QUICKS, fallbackAnswer, ACTIONS, sansUtm, clesDuMoment, type ActionDef } from "../chatbot-kb";
import { offreNoel, REPONSE_NOEL } from "../noel.mjs";
import { tropheeActif, compteTrophee, REPONSE_TROPHEE } from "../trophee.mjs";
import { BOXING_CENTER_SALLES } from "../data";
import "./chatbot.css";

type Msg = { role: "bot" | "user"; text: string; html?: boolean; actions?: ActionDef[] };

/** Clés → boutons (labels personnalisables : « clé:Label » pour les réponses non-FR). */
function resolveActions(keys: string[]): ActionDef[] {
  const out: ActionDef[] = [];
  /* SAISON SEULE (17/12) : hors de la page Tarifs, l'étudiant et l'adulte cèdent leur bouton à Noël jusqu'au 31 */
  if (offreNoel() && !/^\/tarifs\/?$/.test(location.pathname)) keys = keys.map((k) => (/^(etudiant|adulte)\b/.test(k) ? "noel" : k));
  for (const k of keys) {
    const [key, ...rest] = k.split(":");
    const def = ACTIONS[key.trim()];
    if (!def) continue; // clé inconnue = lien halluciné → ignoré
    const label = rest.join(":").trim();
    if (!out.some((a) => a.href === def.href)) out.push(label ? { ...def, label } : def);
    if (out.length >= 3) break;
  }
  return out;
}

/** Extrait le marqueur [boutons: …] de la réponse IA, et convertit en boutons
 *  toute URL connue restée en clair (filet pour les réponses hors protocole). */
function parseReply(raw: string): { text: string; actions: ActionDef[] } {
  let text = raw;
  const keys: string[] = [];
  text = text.replace(/\[\s*(?:boutons|buttons)\s*:\s*([^\]]+)\]/gi, (_, list: string) => {
    keys.push(...list.split(",").map((s) => s.trim()).filter(Boolean));
    return "";
  });
  // URLs connues écrites en clair → bouton correspondant, URL retirée du texte
  const byHref = Object.entries(ACTIONS);
  text = text.replace(/(?:https?:\/\/)?box-plus\.vercel\.app[\w\/#-]*/gi, (u) => {
    const href = (u.startsWith("http") ? u : `https://${u}`).replace(/\/$/, "");
    // le catalogue porte ses UTM ; l’IA écrit l’URL nue → on compare sans traçage
    const hit = byHref.find(([, d]) => sansUtm(d.href || "") === href);
    if (hit && !keys.some((k) => k.split(":")[0] === hit[0])) keys.push(hit[0]);
    return hit ? "la boutique en ligne" : u;
  });
  text = text.replace(/\s{2,}/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
  return { text, actions: resolveActions(keys) };
}

/* Gus, le gant du coin. Un SVG : net a toutes les tailles, quelques
   centaines d'octets, et il ne prend le prenom d'aucun coach du club. */
const BOT_AVATAR = "/mascotte.svg";
const BOT_NOM = "Gus";
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
// numéro FR : +33 ou 0, puis 9 chiffres groupés librement (espaces, points, tirets)
const PHONE_RE = /(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/;
// « je m’appelle X », « moi c’est X », « mon prénom est X »… (déclencheurs
// SPÉCIFIQUES à un prénom — pas de « c’est » nu qui capterait « c’est ouvert »)
const NAME_RE = /(?:je m['’ ]?appelle|moi c['’ ]?est|mon nom est|mon pr[ée]nom (?:est|c['’ ]?est)|je me nomme)\s+([a-zà-öø-ÿ][a-zà-öø-ÿ'’-]+)/i;
const STOP_NAMES = /^(bonjour|salut|coucou|hello|merci|oui|non|ok|d['’]accord|bien|super|cool|pas|ouvert|ferm|combien|quoi|rien|voir|bof|je|j['’]|moi|tu|il|elle|on|nous|vous|ils|c['’]est|c|est|le|la|les|un|une|des|du|de|mon|ma|mes|ton|ta|et|mais|donc|alors|bon|euh|hey|hi|yes|no)$/i;

function sessionId(): string {
  const key = "bcp-chat-session";
  try {
    let id = sessionStorage.getItem(key);
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(key, id); }
    return id;
  } catch { return crypto.randomUUID(); }
}
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const titleCase = (s: string) =>
  s.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());

export function initChatbot() {
  if (document.getElementById("bcp-chat-root")) return;

  const sid = sessionId();
  const profile = { prenom: "", nom: "", email: "", phone: "", salle: "" };
  // le profil survit à la navigation (même session) : jamais redemander, et
  // les formulaires du site se préremplissent avec (voir initPartnerForm)
  try { Object.assign(profile, JSON.parse(sessionStorage.getItem("bcp-chat-profile") || "{}")); } catch { /* profil vierge */ }
  const saveProfile = () => { try { sessionStorage.setItem("bcp-chat-profile", JSON.stringify(profile)); } catch { /* stockage indispo */ } };
  const aiHistory: { role: string; content: string }[] = [];
  let opened = false;
  let typing = false;
  let exchanges = 0;      // nombre de réponses IA données
  let nudged = false;     // l’invitation douce à laisser un contact a-t-elle été faite ?
  let expectName = false; // le bot vient de demander le prénom
  let leadSig = "";       // signature du dernier lead envoyé (anti-doublon)
  let callbackAsked = false;

  const root = document.createElement("div");
  root.id = "bcp-chat-root";
  root.className = "bcp-chat";
  root.innerHTML = `
    <button type="button" class="bcp-chat__launcher" id="bcp-chat-launcher" aria-label="Ouvrir l’assistant Boxing Center">
      <span class="bcp-chat__launcher-icon" aria-hidden="true">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none"><mask id="bc-m-portet" maskUnits="userSpaceOnUse"><rect width="24" height="24" fill="#fff"/><path d="M7.4 8.6 11.0 9.9 11.0 11.7 7.4 10.3Z" fill="#000"/><path d="M16.6 8.6 13.0 9.9 13.0 11.7 16.6 10.3Z" fill="#000"/><rect x="10.1" y="14.8" width="3.8" height="1.4" rx=".65" fill="#000"/></mask><path d="M4.4 12.9a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z" fill="currentColor"/><path d="M19.6 12.9a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z" fill="currentColor"/><path d="M12 .9 20.4 7.4v7.2c0 1.9-1 3.3-2.7 4.1l.9 3.1a.55.55 0 0 1-.8.63l-3.6-2.2a11 11 0 0 1-2.2.2c-4.6 0-8.4-2.3-8.4-5.9V7.4Z" fill="currentColor" mask="url(#bc-m-portet)"/></svg>
      </span>
      <span class="bcp-chat__launcher-pulse" aria-hidden="true"></span>
    </button>
    <section class="bcp-chat__panel" id="bcp-chat-panel" aria-label="Assistant Boxing Center" hidden>
      <header class="bcp-chat__head">
        <img class="bcp-chat__head-avatar" src="${BOT_AVATAR}" alt="" width="40" height="40" decoding="async" />
        <div class="bcp-chat__head-text">
          <strong>${BOT_NOM} · Boxing Center Portet</strong>
          <span class="bcp-chat__status">Dans ton coin · en ligne</span>
        </div>
        <button type="button" class="bcp-chat__close" id="bcp-chat-close" aria-label="Fermer">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
        </button>
      </header>
      <div class="bcp-chat__body">
        <div class="bcp-chat__messages" id="bcp-chat-messages" role="log" aria-live="polite" data-lenis-prevent></div>
      </div>
      <div class="bcp-chat__footer">
        <div class="bcp-chat__suggestions" id="bcp-chat-suggestions" hidden data-lenis-prevent></div>
        <form class="bcp-chat__form" id="bcp-chat-form">
          <input class="bcp-chat__input" id="bcp-chat-input" type="text" autocomplete="off" placeholder="Écrivez votre message…" />
          <button class="bcp-chat__send" type="submit" aria-label="Envoyer">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 12h14M14 6l6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </form>
      </div>
    </section>`;
  document.body.appendChild(root);

  const panel = root.querySelector<HTMLElement>("#bcp-chat-panel")!;
  const launcher = root.querySelector<HTMLButtonElement>("#bcp-chat-launcher")!;
  const closeBtn = root.querySelector<HTMLButtonElement>("#bcp-chat-close")!;
  const messagesEl = root.querySelector<HTMLElement>("#bcp-chat-messages")!;
  const suggestionsEl = root.querySelector<HTMLElement>("#bcp-chat-suggestions")!;
  const form = root.querySelector<HTMLFormElement>("#bcp-chat-form")!;
  const input = root.querySelector<HTMLInputElement>("#bcp-chat-input")!;

  const messages: Msg[] = [];

  function escapeHtml(s: string) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
  }
  function escapeAttr(s: string) { return s.replace(/"/g, "&quot;"); }

  function withPrefill(href: string): string {
    if (!/box-plus\.vercel\.app/.test(href)) return href;
    const p: Record<string, string> = {};
    if (profile.prenom) p.first_name = profile.prenom;
    if (profile.nom) p.last_name = profile.nom;
    if (profile.email) p.email = profile.email;
    if (profile.phone) p.phone = profile.phone;
    if (!Object.keys(p).length) return href;
    try {
      const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(p))))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      return href + (href.includes("#") ? "&" : "#") + "bcp=" + b64;
    } catch { return href; }
  }

  function renderMessages() {
    messagesEl.innerHTML = messages
      .map((m) => {
        const avatar = m.role === "bot"
          ? `<img class="bcp-chat__msg-avatar" src="${BOT_AVATAR}" alt="" width="26" height="26" decoding="async" />`
          : "";
        const bubble = `<div class="bcp-chat__bubble">${m.html ? m.text : escapeHtml(m.text)}</div>`;
        const actions = m.actions?.length
          ? `<div class="bcp-chat__actions">${m.actions
              .map((a) => {
                if (a.act)
                  return `<button type="button" class="bcp-chat__action bcp-chat__action--act" data-act="${escapeAttr(a.act)}"><span>${escapeHtml(a.label)}</span></button>`;
                if (a.variant === "trophee") {
                  /* Libellé traduit par l'IA (autre langue) : on l'affiche tel quel ; sinon la date du gala. */
                  const date = a.label === ACTIONS.trophee.label
                    ? `Ven. 13 nov. · 19h<small>Le site du gala</small>`
                    : escapeHtml(a.label);
                  return `<a class="bcp-chat__action bcp-chat__action--ext bcp-chat__action--trophee" href="${escapeAttr(a.href || "")}" target="_blank" rel="noopener" aria-label="${escapeAttr(a.label)}"><span class="trophee-logo" aria-hidden="true"><span class="trophee-logo__mot">Boxing<br>Trophy</span><span class="trophee-logo__n">19</span></span><span class="bcp-trophee__d" aria-hidden="true">${date}</span><svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 9 9 3M4.5 3H9v4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`;
                }
                const href = withPrefill(a.href || "");
                const ext = /^https?:/i.test(href);
                const tel = href.startsWith("tel:");
                return `<a class="bcp-chat__action${ext ? " bcp-chat__action--ext" : ""}${a.variant === "noel" ? " bcp-chat__action--noel" : ""}" href="${escapeAttr(href)}"${
                  ext ? ` target="_blank" rel="noopener"` : tel ? "" : ` data-nav`
                }><span>${escapeHtml(a.label)}</span>${ext ? `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 9 9 3M4.5 3H9v4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ""}</a>`;
              })
              .join("")}</div>`
          : "";
        return `<div class="bcp-chat__msg bcp-chat__msg--${m.role}">${avatar}<div class="bcp-chat__stack">${bubble}${actions}</div></div>`;
      })
      .join("");
    if (typing) {
      messagesEl.insertAdjacentHTML("beforeend",
        `<div class="bcp-chat__msg bcp-chat__msg--bot bcp-chat__msg--typing">
          <img class="bcp-chat__msg-avatar" src="${BOT_AVATAR}" alt="" width="26" height="26" decoding="async" />
          <div class="bcp-chat__bubble"><span class="bcp-chat__dots"><i></i><i></i><i></i></span></div>
        </div>`);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function botSay(text: string, pause = 600, actions?: ActionDef[]) {
    typing = true; renderMessages();
    await delay(pause);
    typing = false;
    messages.push({ role: "bot", text, actions });
    renderMessages();
  }
  function userSay(text: string) { messages.push({ role: "user", text }); renderMessages(); }
  const setPlaceholder = (t: string) => (input.placeholder = t);

  // ---------- suggestions (chips) ----------
  function showChips() {
    /* Jusqu'au gala, la première puce (les deux offres) cède sa place au Trophy. */
    const trophee = tropheeActif();
    /* Jusqu'au 31/12, la puce de Noël passe devant les autres (src/noel.mjs). */
    const noel = !trophee && offreNoel();
    const qs = (trophee
      ? `<button type="button" class="bcp-chip--trophee" data-trophee>Boxing Trophy <i>19</i> · ${compteTrophee() === "Ce soir" ? "ce soir" : "13 nov."}</button>`
      : noel ? `<button type="button" class="bcp-chip--noel" data-noel>Offres de Noël · 149€ / 99€</button>` : "") + (trophee ? QUICKS.slice(1, 5) : noel ? QUICKS.slice(0, 4) : QUICKS.slice(0, 5))
      .map((f) => `<button type="button" data-q="${escapeAttr(f.q)}">${escapeHtml(f.label)}</button>`)
      .join("");
    const callback = `<button type="button" class="bcp-chat__suggestion--escalation" data-callback>📞 Être rappelé</button>`;
    suggestionsEl.hidden = false;
    suggestionsEl.innerHTML = qs + callback;
  }
  function hideChips() { suggestionsEl.hidden = true; suggestionsEl.innerHTML = ""; }

  // ---------- capture de coordonnées au fil de l’eau ----------
  function contextString() {
    const bits: string[] = [];
    if (profile.prenom) bits.push(`Prénom : ${profile.prenom}`);
    if (profile.salle) bits.push(`Salle souhaitée : ${profile.salle}`);
    if (profile.email) bits.push(`Email connu`);
    if (profile.phone) bits.push(`Téléphone connu`);
    return bits.join(". ");
  }
  function maybeSubmitLead(event: string) {
    // on n’envoie que si on a un moyen de recontact, et une seule fois par état
    if (!profile.email && !profile.phone) return;
    const sig = JSON.stringify(profile);
    if (sig === leadSig) return;
    leadSig = sig;
    submitLead({
      event, sessionId: sid,
      prenom: profile.prenom, nom: profile.nom,
      name: [profile.prenom, profile.nom].filter(Boolean).join(" ").trim(),
      email: profile.email, phone: profile.phone, salle: profile.salle,
    }).catch(() => { /* silencieux : ne bloque jamais la conversation */ });
  }
  /** Extrait prénom/email/téléphone/salle du message. Renvoie true si du neuf a été capté. */
  function extract(text: string): boolean {
    let found = false;
    const email = text.match(EMAIL_RE);
    if (email && !profile.email) { profile.email = email[0]; found = true; }
    const phone = text.match(PHONE_RE);
    if (phone && !profile.phone) { profile.phone = phone[0].replace(/\s+/g, " ").trim(); found = true; }
    const salle = BOXING_CENTER_SALLES.find((s) => new RegExp(`\\b${s.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
    if (salle && !profile.salle) { profile.salle = salle.label; found = true; }
    if (!profile.prenom) {
      const m = text.match(NAME_RE);
      let name = m?.[1]?.trim();
      // le bot vient de demander le prénom : un mot simple suffit
      if (!name && expectName) {
        /* On n'accepte un mot nu comme prénom que si la réponse EST un
           prénom : au plus trois mots. Sans cette borne, le premier mot
           d'une phrase entière devenait le prénom — constaté en test, le
           bot a répondu « Salut Je ! » à « Je m'intéresse à l'abonnement ». */
        const mots = text.trim().split(/\s+/);
        const w = mots[0];
        if (mots.length <= 3 && w && w.length >= 2 && !EMAIL_RE.test(w) && !/\d/.test(w) && !STOP_NAMES.test(w)) name = w;
      }
      if (name && !STOP_NAMES.test(name)) { profile.prenom = titleCase(name.split(/\s+/)[0]); found = true; }
    }
    expectName = false;
    return found;
  }

  // ---------- conversation ----------
  async function answer(text: string) {
    const gotNew = extract(text);
    if (gotNew) maybeSubmitLead(callbackAsked ? "callback_request" : "lead_collected");

    hideChips();
    let reply = "";
    let actions: ActionDef[] = [];
    try {
      const raw = await askAi(text, aiHistory.slice(-6), contextString());
      const parsed = parseReply(raw);
      reply = parsed.text;
      actions = parsed.actions;
    } catch {
      const fb = fallbackAnswer(text); // hors-ligne / dev : repli mots-clés
      reply = fb.text;
      actions = resolveActions(fb.actions);
    }
    aiHistory.push({ role: "user", content: text }, { role: "assistant", content: reply });
    await botSay(reply, 600, actions);
    exchanges++;

    // remerciement discret quand on vient de récupérer un contact
    if (gotNew && (profile.email || profile.phone) && callbackAsked) {
      callbackAsked = false;
      await botSay(`C’est noté${profile.prenom ? `, ${profile.prenom}` : ""} — un coach te recontacte très vite. 💪`, 500, resolveActions(clesDuMoment(["etudiant", "adulte", "planning"])));
    }
    // invitation douce (une seule fois) à laisser un contact
    else if (!nudged && exchanges >= 2 && !profile.email && !profile.phone) {
      nudged = true;
      await botSay("Au fait — si tu veux qu’un coach te rappelle ou t’envoie le planning, laisse-moi ton prénom et un numéro ou un email, quand tu veux. 😉", 500, resolveActions(["rappel"]));
    }
    showChips();
  }

  async function startCallback() {
    callbackAsked = true;
    hideChips();
    if (profile.email || profile.phone) {
      // on a déjà de quoi le joindre
      maybeSubmitLead("callback_request");
      await botSay(`Parfait${profile.prenom ? `, ${profile.prenom}` : ""} ! Je transmets ta demande — un coach te rappelle très vite. En attendant, une question sur le club ?`);
      callbackAsked = false;
      showChips();
      return;
    }
    expectName = !profile.prenom;
    await botSay(profile.prenom
      ? `Avec plaisir ${profile.prenom} ! Laisse-moi un numéro ou un email et un coach te rappelle.`
      : "Avec plaisir ! Dis-moi ton prénom et un numéro (ou un email) et un coach te rappelle.");
    setPlaceholder("Ton prénom et ton numéro…");
  }

  async function openPanel() {
    panel.hidden = false;
    panel.classList.add("bcp-chat__panel--open");
    root.classList.add("bcp-chat--open");
    launcher.setAttribute("aria-expanded", "true");
    launcher.setAttribute("aria-label", "Fermer l’assistant Boxing Center");
    if (!opened) {
      opened = true;
      const page = document.body.dataset.page || "";
      /* ================================================================
         L'ACCUEIL — on dit bonjour, on ne dit pas « je te regarde ».

         Le premier message disait « Tu regardes les offres 👀 ». C'était
         juste, et c'était le problème : annoncer à quelqu'un qu'on suit sa
         navigation le fait reculer, même quand on a raison. Un vendeur qui
         s'approche en disant « je vous ai vu regarder les gants » n'est pas
         serviable, il est inquiétant.

         La page reste connue — c'est ce qui rend l'aide utile — mais elle
         n'est plus ANNONCÉE : elle décide seulement de quoi on parle.
         Deux temps, comme quelqu'un qui aborde bien : d'abord bonjour et
         qui on est, ensuite ce qu'on propose. Et on finit toujours par une
         question ouverte, jamais par une offre.
         ================================================================ */
      /* Trois temps, dans cet ordre, et jamais plus long que ça :
         1. bonjour + JE VOIS OÙ VOUS ÊTES — le dire simplement, sans
            emoji d'œil ni formule qui sonne comme de la surveillance ;
         2. UN fait vrai et utile sur cette page-là — c'est ce qui fait la
            différence entre un assistant et un pop-up ;
         3. une question ouverte, pour qu'on regarde ensemble.
         Chaque bulle tient en une ligne : plus c'est court et plus c'est
         informatif, plus c'est lu. Les chiffres viennent de content.json —
         neuf disciplines, cinq coachs, sept formules, six boxeurs. */
      const ACCUEILS: Record<string, [string, string, string[]]> = {
        home: ["Bonjour 👋 Moi c’est Gus. Je vois que vous découvrez la salle.",
          "600 m², un ring, une cage MMA, 24 sacs. Dites-moi ce qui vous attire, je vous dis quand venir.",
          ["etudiant", "adulte", "disciplines"]],
        /* Sur cette page le visiteur COMPARE déjà : on lui pose les deux
           montants exacts, l'étudiant d'abord, et le comptant pour qui veut
           payer en une fois. Les chiffres côte à côte, il choisit. */
        tarifs: ["Bonjour 👋 Moi c’est Gus. Je vois que vous comparez les tarifs.", "Sans engagement, l’étudiant est à 36,99 € toutes les 4 semaines, carte étudiante requise, et l’adulte à 44,99 € — les 5 salles, tous les cours. Pour régler en une fois, il y a aussi le comptant sur 3, 6 ou 12 mois. Laquelle vous parle ?", ["etudiant", "adulte", "comptant"]],
        activites: ["Bonjour 👋 Moi c’est Gus. Je vois que vous regardez les disciplines.", "Neuf, du baby boxe au MMA. Dites-moi votre objectif, je vous oriente.", ["planning", "etudiant", "adulte"]],
        plannings: ["Bonjour 👋 Moi c’est Gus. Je vois que vous cherchez un créneau.", "Ouvert du lundi au samedi, 10h–21h30. Donnez-moi vos dispos, je vous dis lequel prendre.", ["etudiant", "adulte", "disciplines"]],
        coachs: ["Bonjour 👋 Moi c’est Gus. Je vois que vous regardez l’équipe.", "Cinq coachs, diplômés FFBoxe, FFKMDA et FMMAF. Une question sur l’un d’eux ?", ["etudiant", "adulte", "boxeurs"]],
        boxeurs: ["Bonjour 👋 Moi c’est Gus. Je vois que vous regardez les compétiteurs.", "Six athlètes de la Team Tapia, tous formés ici. Envie de commencer ?", ["etudiant", "adulte", "coachs"]],
        partenaires: ["Bonjour 👋 Moi c’est Gus. Je vois que vous êtes sur la page partenaires.", "Privatisation, entreprise, sponsoring : décrivez votre projet, je le transmets au club.", ["appeler", "contact"]],
        contact: ["Bonjour 👋 Moi c’est Gus. Je vois que vous cherchez à nous joindre.", "09 56 65 37 82 — ou laissez-moi votre numéro, un coach rappelle dans la journée.", ["appeler", "rappel"]],
        "premiere-seance": ["Bonjour 👋 Moi c’est Gus. Je vois que vous préparez votre première séance.", "Aucun niveau demandé, pas de sparring imposé. Une question ?", ["etudiant", "adulte", "essai"]],
        galerie: ["Bonjour 👋 Moi c’est Gus. Je vois que vous parcourez la galerie.", "600 m², un ring, une cage MMA, 24 sacs. Envie de voir en vrai ?", ["etudiant", "adulte", "disciplines"]],
      };
      /* SAISON SEULE (17/12) : jusqu'au 31, l'assistant tend Noël, pas l'étudiant ni l'adulte. */
      if (offreNoel()) {
        ACCUEILS.tarifs = ["Bonjour 👋 Moi c’est Gus. Je vois que vous comparez les tarifs.", "Jusqu’au 31 décembre, deux offres de Noël : 6 mois à 149 € au lieu de 250 €, ou 3 mois à 99 € au lieu de 150 €, badge et frais d’inscription inclus. Laquelle vous parle ?", ["noel", "comptant"]];
        for (const k of Object.keys(ACCUEILS)) ACCUEILS[k][2] = [...new Set(ACCUEILS[k][2].map((x) => (x === "etudiant" || x === "adulte" ? "noel" : x)))];
      }
      const [BONJOUR, suite, wKeys] = ACCUEILS[page] || [
        "Bonjour 👋 Moi c’est Gus. Je suis l’assistant du club.",
        "Horaires, disciplines, tarifs — posez votre question (FR/EN).",
        ["etudiant", "adulte", "tarifs"],
      ];
      /* Deux bulles plutôt qu'un pavé : on laisse le bonjour arriver seul,
         puis la proposition. C'est le rythme d'une conversation, et ça évite
         le mur de texte qui tombe d'un bloc. */
      await botSay(BONJOUR, 500);
      await botSay(suite, 650, resolveActions(clesDuMoment(wKeys)));
      /* Le prénom en TROISIÈME bulle, jamais avant : après deux messages qui
         ont déjà rendu service, ce n'est plus une exigence posée à l'entrée,
         c'est une conversation qui commence. Et on ne le redemande jamais à
         quelqu'un qui l'a déjà donné — c'est la première chose qui trahit
         un robot. */
      if (!profile.prenom) {
        expectName = true;
        await botSay("Et vous, comment vous appelez-vous ?", 420);
      }
      showChips();
    }
    input.focus();
  }
  function closePanel() {
    panel.hidden = true;
    panel.classList.remove("bcp-chat__panel--open");
    root.classList.remove("bcp-chat--open");
    launcher.setAttribute("aria-expanded", "false");
    launcher.setAttribute("aria-label", "Ouvrir l’assistant Boxing Center");
  }

  // ---------- événements ----------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || typing) return;
    input.value = "";
    userSay(text);
    await answer(text);
  });

  // bouton d'action INTERNE : le routeur fait la navigation douce (capture),
  // nous on referme le panneau pour laisser la page se montrer
  messagesEl.addEventListener("click", (e) => {
    const act = (e.target as Element).closest<HTMLElement>("button[data-act]");
    if (act) {
      if (act.dataset.act === "rappel") void startCallback();
      return;
    }
    const lien = (e.target as Element).closest<HTMLAnchorElement>("a[data-nav]");
    if (!lien) return;
    closePanel();
  });

  suggestionsEl.addEventListener("click", async (e) => {
    const target = e.target as HTMLElement;
    if (target.closest("button[data-callback]")) { await startCallback(); return; }
    if (target.closest("button[data-noel]")) {
      /* Réponse posée ici, comme celle du gala : un prix et une date de fin ne s'improvisent pas. */
      const q = "C’est quoi les offres de Noël ?";
      userSay(q);
      hideChips();
      aiHistory.push({ role: "user", content: q }, { role: "assistant", content: REPONSE_NOEL });
      await botSay(REPONSE_NOEL, 600, resolveActions(["noel"]));
      showChips();
      return;
    }
    if (target.closest("button[data-trophee]")) {
      /* Réponse posée ici, pas demandée à l'IA : la date, l'heure et le prix
         d'un gala ne s'improvisent pas. L'IA garde le fil pour la suite. */
      const q = "C’est quoi le Boxing Trophy 19 ?";
      userSay(q);
      hideChips();
      aiHistory.push({ role: "user", content: q }, { role: "assistant", content: REPONSE_TROPHEE });
      await botSay(REPONSE_TROPHEE, 600, resolveActions(["trophee"]));
      showChips();
      return;
    }
    const q = target.closest<HTMLButtonElement>("button[data-q]");
    if (q) { const text = q.dataset.q || ""; userSay(text); await answer(text); }
  });

  launcher.addEventListener("click", () => {
    congedierAmorce();
    if (root.classList.contains("bcp-chat--open")) closePanel();
    else void openPanel();
  });
  closeBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); closePanel(); });

  /* ================================================================
     L'ASSISTANT SE PRÉSENTE TOUT SEUL — une fois, au bon moment.

     Le bot était une bulle muette dans un coin : il fallait deviner
     qu'il servait à quelque chose, et personne ne clique sur ce qu'il
     n'a pas compris. Il se présente donc de lui-même — mais seulement
     quand le visiteur a montré qu'il lisait (il a fait défiler la page),
     jamais à l'arrivée : s'ouvrir sur le nez de quelqu'un qui vient
     d'atterrir, c'est le geste qui fait fermer l'onglet.

     TROIS GARDE-FOUS, et ils comptent autant que l'ouverture :
     · UNE SEULE FOIS par session — on note le passage, on ne recommence
       pas de page en page (le routeur ne recharge pas le site) ;
     · JAMAIS si le visiteur a déjà touché au bot — celui qui l'a fermé
       a répondu, on ne redemande pas ;

     SUR MOBILE, le panneau est une feuille qui couvre l'écran : l'ouvrir
     tout seul volerait la lecture en cours. Le téléphone reçoit donc une
     AMORCE — une bulle posée à côté du lanceur, avec la première phrase
     et un bouton ; le message est vu, la page reste au visiteur. Un doigt
     dessus et le panneau s'ouvre pour de bon.
     ================================================================ */
  const CLE_AUTO = "bcp-chat-auto";
  const SEUIL_PX = 900;          // « il a lu quelque chose »
  const SEUIL_PART = 0.28;       // …ou 28 % d'une page courte
  let amorceEl: HTMLElement | null = null;

  function congedierAmorce() {
    amorceEl?.remove();
    amorceEl = null;
  }

  /** La bulle d'amorce du mobile : le message se voit, la page reste lisible. */
  function poserAmorce(texte: string) {
    if (amorceEl) return;
    amorceEl = document.createElement("div");
    amorceEl.className = "bcp-chat__amorce";
    amorceEl.setAttribute("role", "status");
    amorceEl.innerHTML =
      `<button type="button" class="bcp-chat__amorce-fermer" aria-label="Masquer le message de l’assistant">` +
      `<svg width="10" height="10" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>` +
      `<p class="bcp-chat__amorce-texte">${texte}</p>` +
      `<span class="bcp-chat__amorce-cta">Discuter →</span>`;
    amorceEl.addEventListener("click", (e) => {
      if ((e.target as Element).closest(".bcp-chat__amorce-fermer")) { congedierAmorce(); return; }
      congedierAmorce();
      void openPanel();
    });
    root.appendChild(amorceEl);
  }

  function presentation() {
    try { if (sessionStorage.getItem(CLE_AUTO)) return; } catch { /* stockage indispo */ }

    let fait = false;
    const marquer = () => { try { sessionStorage.setItem(CLE_AUTO, "1"); } catch { /* stockage indispo */ } };

    /* Le morceau de bravoure de la page : le premier portail. Tant qu'il
       occupe l'ecran, on ne parle pas par-dessus. */
    const vortex = document.querySelector<HTMLElement>(".portal");

    const momentVenu = () => {
      if (vortex) {
        /* On attend que le BAS du vortex soit passe au-dessus du regard :
           le visiteur en est sorti, l'effet a joue, il redescend vers le
           contenu. C'est la seconde ou il est disponible. */
        const bas = vortex.getBoundingClientRect().bottom;
        return bas < window.innerHeight * 0.25;
      }
      /* Pas de portail sur cette page : on retombe sur la distance lue. */
      const h = document.documentElement;
      const parcouru = h.scrollTop || window.scrollY || 0;
      const total = Math.max(1, h.scrollHeight - h.clientHeight);
      return parcouru >= SEUIL_PX || parcouru / total >= SEUIL_PART;
    };

    const regarder = () => {
      if (fait || opened || root.classList.contains("bcp-chat--open")) return;
      if (!momentVenu()) return;
      fait = true;
      marquer();
      /* Une vraie respiration. 650 ms, c'etait le temps d'un reflexe :
         le panneau s'ouvrait pendant que l'oeil cherchait encore ou se
         poser apres l'animation. 1,6 s, c'est le temps de reprendre sa
         lecture — et l'assistant arrive dans un moment calme. */
      setTimeout(() => {
        if (opened || root.classList.contains("bcp-chat--open")) return;
        if (window.matchMedia("(max-width: 480px)").matches) {
          poserAmorce(tropheeActif()
            ? "Le Boxing Trophy 19, c’est ici le 13 novembre. Une question ? Je réponds tout de suite."
            : "Une question sur les offres ou les horaires ? Je réponds tout de suite.");
        } else {
          void openPanel();
        }
      }, 1600);
    };

    /* On LIT la position, on n'attend pas qu'on nous la signale : Lenis
       absorbe les evenements `scroll` de cette page, l'ecouteur ne se
       reveillait donc jamais. Un intervalle plutot qu'une image — rAF gele
       des que l'onglet passe en arriere-plan, et quelqu'un qui ouvre le site
       dans un onglet pour y revenir n'aurait jamais vu l'assistant. */
    const minuteur = setInterval(() => {
      regarder();
      if (fait) clearInterval(minuteur);
    }, 300);
    setTimeout(() => clearInterval(minuteur), 180000);
    regarder();  // page déjà défilée (retour arrière, ancre) : on tranche tout de suite
  }
  presentation();
}
