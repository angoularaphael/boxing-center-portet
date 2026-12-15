/* =====================================================================
   NOËL — LA SAISON (moteur commun, une copie par site, réglée en tête)

   Ce fichier habille un site entier pour Noël, comme la boutique habille
   le sien — sans lui reprendre un seul objet. La boutique pose des
   ampoules, de la neige ronde et un cadeau rouge ; chaque club reçoit
   ICI sa propre matière, tirée de son identité :
     · braises    (Portet)        des braises montent et se figent en étoiles
     · pochoir    (Minimes)       des étoiles découpées au pochoir tombent
     · bokeh      (Saint-Cyprien) des lumières floues dérivent sur la fresque
     · cristaux   (Ramonville)    des flocons à huit branches, comme l'octogone
     · paillettes (États-Unis)    des paillettes d'or tournent, une étoile passe
   Quatre couches, réglées par site (SAISON, plus bas) :
     1. le ciel : un canevas sur toute la fenêtre, sous la barre et les
        fenêtres, qui ne prend jamais un clic ;
     2. le geste : toucher le fond de la page fait jaillir la matière du
        site à cet endroit (jamais sur un lien, un bouton, un champ) ;
     3. le cadre : l'ornement posé sous la barre (donné par le site) ;
     4. le chrono : chaque [data-noel-chrono] compte à la seconde jusqu'au
        31/12 à 23 h 59 59 (heure de Paris) — le dernier round de l'année.
   Coûts tenus : 40 particules sur téléphone, 70 sur ordinateur ; le
   canevas dort onglet caché ; rien ne bouge en prefers-reduced-motion
   (le chrono, lui, compte toujours). Après l'heure : tout s'éteint.
   ===================================================================== */
(function () {
  'use strict';
  var SAISON = window.NOEL_SAISON || {};
  /* la date de fin vient du site (sa constante unique), jamais d'ici */
  var FIN = Date.parse(SAISON.fin);
  if (!(Date.now() < FIN)) return;
  var TYPE = SAISON.matiere || 'paillettes';
  var reduit = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tactile = window.matchMedia && matchMedia('(pointer: coarse)').matches;

  /* ------------------------------ le chrono ------------------------------ */
  var deux = function (n) { return (n < 10 ? '0' : '') + n; };
  function chrono() {
    var r = Math.max(0, FIN - Date.now());
    var j = Math.floor(r / 864e5), h = Math.floor(r / 36e5) % 24, m = Math.floor(r / 6e4) % 60, s = Math.floor(r / 1e3) % 60;
    var els = document.querySelectorAll('[data-noel-chrono]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var u = el.querySelectorAll('[data-u]');
      if (u.length) {
        for (var k = 0; k < u.length; k++) {
          var t = u[k].getAttribute('data-u');
          var v = t === 'j' ? String(j) : t === 'h' ? deux(h) : t === 'm' ? deux(m) : deux(s);
          if (u[k].textContent !== v) u[k].textContent = v;
        }
      } else {
        el.textContent = j + ' j ' + deux(h) + ':' + deux(m) + ':' + deux(s);
      }
      if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', 'Fin des offres dans ' + j + ' jours et ' + h + ' heures');
    }
    if (r === 0) document.documentElement.setAttribute('data-noel-fini', '');
  }
  chrono();
  setInterval(chrono, 1000);

  /* ------------------- l'échéancier 3x (les vraies dates) -------------------
     La boutique : une échéance aujourd'hui, puis une tous les 30 jours. 149 € →
     49,68 € puis 2 × 49,66 € ; 99 € → 3 × 33 €. [data-noel-3x="149"] reçoit
     « 49,68 € aujourd'hui, 49,66 € le 14 janv., 49,66 € le 13 févr. ». */
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  function euros(c) { return (c / 100).toFixed(2).replace('.', ',') + ' €'; }
  function echeancier(prix) {
    var total = prix * 100, part = Math.floor(total / 3), premiere = total - 2 * part;
    var jour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('/');
    var base = Date.UTC(+jour[2], +jour[1] - 1, +jour[0]);
    var date = function (n) { var d = new Date(base + n * 864e5); return d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()]; };
    return [euros(premiere) + ' aujourd’hui', euros(part) + ' le ' + date(30), euros(part) + ' le ' + date(60)];
  }
  window.NoelEcheancier = echeancier;
  [].forEach.call(document.querySelectorAll('[data-noel-3x]'), function (el) {
    el.textContent = echeancier(+el.getAttribute('data-noel-3x')).join(', ');
  });

  /* -------------------------------- le son --------------------------------
     Aucun fichier : une cloche de ring (partiels inharmoniques, comme le
     bronze) et un tintement, synthétisés au moment du geste. Jamais avant un
     geste (les navigateurs l'interdisent, et c'est juste). */
  var audio = null;
  function son() {
    /* le site garde la main sur le son : s'il est coupé chez lui, Noël se tait aussi */
    if (typeof SAISON.muet === 'function' && SAISON.muet()) return null;
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  function frappe(t0, fond, vol) {
    var a = son(); if (!a) return;
    [[1, 1], [2.76, 0.45], [5.4, 0.25], [8.93, 0.12]].forEach(function (pp) {
      var o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = fond * pp[0];
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol * pp[1], t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2 / Math.sqrt(pp[0]));
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 2.4);
    });
  }
  /* un timbre de célesta (harmoniques justes, extinction courte) : pour chanter, pas pour sonner */
  function celesta(t0, f, vol) {
    var a = son(); if (!a) return;
    [[1, 1], [2, 0.3], [3, 0.1], [4.16, 0.05]].forEach(function (pp) {
      var o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = f * pp[0];
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol * pp[1], t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.3 / pp[0]);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 1.4);
    });
  }
  /* « Jingle Bells » (J. Pierpont, 1857, domaine public — « Vive le vent » en France) :
     chaque toucher joue la note suivante ; on tape vite, la chanson se chante. */
  var DO = 523.25, RE = 587.33, MI = 659.26, FA = 698.46, SOL = 783.99;
  var CHANSON = [MI, MI, MI, MI, MI, MI, MI, SOL, DO, RE, MI, FA, FA, FA, FA, FA, MI, MI, MI, MI, MI, RE, RE, MI, RE, SOL,
                 MI, MI, MI, MI, MI, MI, MI, SOL, DO, RE, MI, FA, FA, FA, FA, FA, MI, MI, MI, MI, SOL, SOL, FA, RE, DO];
  var rang = 0;
  /* La chanson par morceaux (Eddy, 16/12) : chaque toucher joue la phrase suivante, avec son rythme ;
     on tape à la suite, les phrases s'enchaînent et la chanson se joue. La file est bornée (2,5 s) :
     cent touchers ne laissent pas une minute de musique derrière eux. */
  var TEMPS = 0.2;
  var PHRASES = [
    [[MI, 1], [MI, 1], [MI, 2]], [[MI, 1], [MI, 1], [MI, 2]], [[MI, 1], [SOL, 1], [DO, 1.5], [RE, .5], [MI, 4]],
    [[FA, 1], [FA, 1], [FA, 1.5], [FA, .5]], [[FA, 1], [MI, 1], [MI, 1], [MI, .5], [MI, .5]],
    [[MI, 1], [RE, 1], [RE, 1], [MI, 1]], [[RE, 2], [SOL, 2]],
    [[MI, 1], [MI, 1], [MI, 2]], [[MI, 1], [MI, 1], [MI, 2]], [[MI, 1], [SOL, 1], [DO, 1.5], [RE, .5], [MI, 4]],
    [[FA, 1], [FA, 1], [FA, 1.5], [FA, .5]], [[FA, 1], [MI, 1], [MI, 1], [MI, .5], [MI, .5]],
    [[SOL, 1], [SOL, 1], [FA, 1], [RE, 1]], [[DO, 4]]
  ];
  /* la basse de chaque phrase, deux octaves plus bas : do, do, do, fa, do, sol, sol, do, do, do, fa, do, sol, do */
  var BASSES = [DO, DO, DO, FA, DO, SOL, SOL, DO, DO, DO, FA, DO, SOL, DO];
  var rangPhrase = 0, finPhrase = 0;
  window.NoelSon = {
    phrase: function () {
      var a = son(); if (!a) return;
      var t = Math.max(a.currentTime + 0.01, finPhrase);
      if (t - a.currentTime > 2.5) return;
      var k = rangPhrase % PHRASES.length, debut = t;
      celesta(debut, BASSES[k] / 4, 0.05);
      PHRASES[k].forEach(function (n) { celesta(t, n[0], 0.085); t += n[1] * TEMPS; });
      if (k === PHRASES.length - 1) { celesta(debut, DO * 1.5, 0.05); celesta(debut + 0.02, DO * 2, 0.045); }
      finPhrase = t; rangPhrase++;
    },
    /* la note suivante de la chanson ; la dernière (le do) se pose avec sa quinte et son octave */
    note: function () {
      var a = son(); if (!a) return;
      var f = CHANSON[rang % CHANSON.length], t = a.currentTime;
      celesta(t, f, 0.09);
      if (rang % CHANSON.length === CHANSON.length - 1) { celesta(t, f * 1.5, 0.05); celesta(t + 0.02, f * 2, 0.04); }
      rang++;
    },
    /* n coups de cloche de ring, espacés comme au gong d'un round */
    cloche: function (n) { var a = son(); if (!a) return; for (var i = 0; i < (n || 1); i++) frappe(a.currentTime + i * 0.32, 660, 0.18); },
    tinte: function (haut) { var a = son(); if (!a) return; frappe(a.currentTime, haut || 1318, 0.06); }
  };

  /* ------------------------------- le cadre -------------------------------
     Posé tout de suite, puis reposé après le chargement : certains sites
     réécrivent leur barre au démarrage (le cadre doit y survivre). Chaque
     cadre vérifie qu'il n'est pas déjà là. */
  function cadre() {
    if (typeof SAISON.cadre !== 'function' || document.documentElement.hasAttribute('data-noel-fini')) return;
    try { SAISON.cadre(); } catch (e) { /* le cadre est un ornement : il ne casse rien */ }
  }
  function objet() {
    if (typeof SAISON.objet !== 'function' || document.documentElement.hasAttribute('data-noel-fini')) return;
    try { SAISON.objet(); } catch (e) { /* l'objet est un jeu : il ne casse rien */ }
  }
  cadre(); objet();
  document.addEventListener('DOMContentLoaded', function () { cadre(); objet(); });
  addEventListener('load', function () { cadre(); objet(); setTimeout(function () { cadre(); objet(); }, 1200); });

  if (reduit) return;
  /* un site léger (sites de proximité) garde la pendule, le 3x, le cadre et l'objet, sans ciel */
  if (SAISON.ciel === false) return;

  /* -------------------------------- le ciel -------------------------------- */
  var cv = document.createElement('canvas');
  cv.className = 'noel-ciel';
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:' + (SAISON.z || 70);
  var ctx = cv.getContext('2d');
  if (!ctx) return;
  var dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0;
  function taille() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  var MAX = (SAISON.nombre || (tactile || innerWidth < 760 ? 40 : 70));
  var parts = [];
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var PAL = SAISON.couleurs || ['#ffffff', '#f2b24a'];
  var OP = SAISON.opacite || 1; /* la matière ne doit jamais gêner la lecture : réglée par site */

  /* chaque matière : naissance (x, y du geste ou du ciel) et dessin */
  function nait(x, y, eclat) {
    var p = { x: x, y: y, a: 0, vie: 0, c: PAL[(Math.random() * PAL.length) | 0], r: 0, vr: 0, s: 1, eclat: !!eclat };
    var TAILLE = SAISON.taille || 1;
    var v = eclat ? rnd(1.2, 3.6) : 0, ang = rnd(0, Math.PI * 2);
    switch (TYPE) {
      case 'braises':
        p.s = rnd(1, 2.4); p.vx = eclat ? Math.cos(ang) * v : rnd(-0.15, 0.15); p.vy = eclat ? Math.sin(ang) * v - 0.6 : rnd(-0.9, -0.4);
        p.duree = rnd(260, 520); p.etoile = rnd(0.4, 0.7); p.c = Math.random() < 0.7 ? '#ffb347' : '#ff7a2f'; break;
      case 'pochoir':
        p.s = rnd(5, 11); p.vx = eclat ? Math.cos(ang) * v : rnd(-0.2, 0.2); p.vy = eclat ? Math.sin(ang) * v : rnd(0.35, 0.9);
        p.r = rnd(0, 6.3); p.vr = rnd(-0.02, 0.02); p.duree = eclat ? rnd(90, 150) : 9e9; p.plein = Math.random() < 0.55; break;
      case 'bokeh':
        p.s = rnd(8, 26); p.vx = eclat ? Math.cos(ang) * v * 0.6 : rnd(-0.12, 0.12); p.vy = eclat ? Math.sin(ang) * v * 0.6 : rnd(-0.25, -0.06);
        p.duree = eclat ? rnd(90, 160) : rnd(500, 900); break;
      case 'neige': /* la neige du quartier : profondeur (taille, vitesse, opacité liées), quelques éclats d'or */
        p.prof = Math.random(); p.s = 1.1 + p.prof * 3.8; p.vx = eclat ? Math.cos(ang) * v : rnd(-0.15, 0.15);
        p.vy = eclat ? Math.sin(ang) * v : 0.35 + p.prof * 1.15; p.duree = eclat ? rnd(90, 150) : 9e9;
        p.or = Math.random() < 0.1; p.c = p.or ? '#f2b24a' : '#ffffff'; break;
      case 'cristaux':
        p.s = rnd(4, 10); p.vx = eclat ? Math.cos(ang) * v : rnd(-0.18, 0.18); p.vy = eclat ? Math.sin(ang) * v : rnd(0.3, 0.75);
        p.r = rnd(0, 6.3); p.vr = rnd(-0.012, 0.012); p.duree = eclat ? rnd(90, 150) : 9e9; break;
      default: /* paillettes */
        p.s = rnd(2.5, 5.5); p.vx = eclat ? Math.cos(ang) * v : rnd(-0.25, 0.25); p.vy = eclat ? Math.sin(ang) * v : rnd(0.45, 1.05);
        p.r = rnd(0, 6.3); p.vr = rnd(-0.08, 0.08); p.duree = eclat ? rnd(80, 140) : 9e9; p.etoile = Math.random() < 0.06;
    }
    p.s *= TAILLE;
    return p;
  }
  function etoile4(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
  }
  function etoile5(x, y, r, rot, plein) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
    for (var i = 0; i < 10; i++) { var rr = i % 2 ? r * 0.45 : r, a = i * Math.PI / 5 - Math.PI / 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath();
    if (plein) ctx.fill(); else { ctx.lineWidth = 1.4; ctx.stroke(); }
    ctx.restore();
  }
  function flocon8(x, y, r, rot) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.lineWidth = 1.1; ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, cx = Math.cos(a), sy = Math.sin(a);
      ctx.moveTo(0, 0); ctx.lineTo(cx * r, sy * r);
      var b = r * 0.55, br = r * 0.28; /* les deux barbes de chaque branche */
      ctx.moveTo(cx * b, sy * b); ctx.lineTo(cx * b + Math.cos(a + 0.7) * br, sy * b + Math.sin(a + 0.7) * br);
      ctx.moveTo(cx * b, sy * b); ctx.lineTo(cx * b + Math.cos(a - 0.7) * br, sy * b + Math.sin(a - 0.7) * br);
    }
    ctx.stroke(); ctx.restore();
  }
  /* un flocon doux, dessiné UNE fois puis tamponné : la neige coûte un drawImage par flocon */
  var flocon = null;
  function floconDoux() {
    if (flocon) return flocon;
    flocon = document.createElement('canvas'); flocon.width = flocon.height = 32;
    var fx = flocon.getContext('2d'), g = fx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    fx.fillStyle = g; fx.fillRect(0, 0, 32, 32);
    return flocon;
  }
  function dessine(p, t) {
    var k = p.vie / p.duree;
    if (p.fixe) { /* une étoile allumée par le visiteur : elle naît d'un éclair, puis palpite */
      var age = Math.min(1, (performance.now() - p.naissance) / 600), tw = 0.6 + 0.4 * Math.sin(t / 260 + p.x * 0.07);
      ctx.globalAlpha = tw; ctx.shadowBlur = 14; ctx.shadowColor = '#f2b24a'; ctx.fillStyle = p.c;
      etoile4(p.x, p.y, p.s * (1 + (1 - age) * 3) * 2.6); return;
    }
    if (p.peinture) { /* la bombe d'or : opaque, puis elle sèche et s'efface */
      ctx.globalAlpha = Math.max(0, 1 - k * k) * 0.9; ctx.shadowBlur = 0; ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.3); ctx.fill(); return;
    }
    switch (TYPE) {
      case 'braises': {
        /* la braise monte ; passé son seuil, elle se fige et devient étoile */
        if (k < p.etoile) {
          ctx.globalAlpha = Math.min(1, p.vie / 30) * 0.85 * OP;
          ctx.shadowBlur = 8; ctx.shadowColor = p.c; ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.3); ctx.fill();
        } else {
          p.vx *= 0.9; p.vy *= 0.9;
          var tw = 0.55 + 0.45 * Math.sin(t / 180 + p.x);
          ctx.globalAlpha = Math.max(0, (1 - k) / (1 - p.etoile)) * tw * OP;
          ctx.shadowBlur = 10; ctx.shadowColor = '#ffe2a0'; ctx.fillStyle = '#fff3d6';
          etoile4(p.x, p.y, p.s * 3.2);
        }
        break;
      }
      case 'pochoir':
        ctx.globalAlpha = (p.eclat ? 1 - k : 0.75) * OP; ctx.shadowBlur = 0;
        ctx.fillStyle = p.c; ctx.strokeStyle = p.c; etoile5(p.x, p.y, p.s, p.r, p.plein); break;
      case 'bokeh': {
        var al = Math.sin(Math.min(1, k) * Math.PI) * (p.eclat ? 0.55 : 0.28);
        var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s);
        g.addColorStop(0, p.c); g.addColorStop(0.55, p.c); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = al * OP; ctx.shadowBlur = 0; ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.3); ctx.fill(); break;
      }
      case 'neige':
        ctx.shadowBlur = 0;
        if (p.or) { /* l'éclat d'or palpite, comme une guirlande au loin */
          ctx.globalAlpha = (p.eclat ? 1 - k : 0.5 + 0.5 * Math.sin(t / 220 + p.x)) * OP; ctx.fillStyle = p.c;
          etoile4(p.x, p.y, p.s * 1.6);
        } else {
          ctx.globalAlpha = (p.eclat ? 1 - k : 0.35 + p.prof * 0.6) * OP;
          var d = p.s * 2.6; ctx.drawImage(floconDoux(), p.x - d / 2, p.y - d / 2, d, d);
        }
        break;
      case 'cristaux':
        ctx.globalAlpha = (p.eclat ? 1 - k : 0.7) * OP; ctx.shadowBlur = 4; ctx.shadowColor = '#cfe8ff';
        ctx.strokeStyle = p.c; flocon8(p.x, p.y, p.s, p.r); break;
      default: {
        var flip = Math.abs(Math.cos(p.r));
        ctx.globalAlpha = (p.eclat ? 1 - k : 0.9) * OP; ctx.shadowBlur = p.etoile ? 8 : 0; ctx.shadowColor = '#ffd77a'; ctx.fillStyle = p.c;
        if (p.etoile) etoile5(p.x, p.y, p.s * 1.8, p.r * 0.2, true);
        else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s * flip / 2, p.s, Math.max(0.6, p.s * flip)); ctx.restore(); }
      }
    }
  }
  var premiers = true;
  function ciel() { /* une particule naît dans le ciel, au bon bord selon la matière ;
                       au premier remplissage, elles sont déjà partout (pas de vague) */
    var monte = TYPE === 'braises' || TYPE === 'bokeh';
    var p = nait(rnd(0, W), monte ? H + rnd(0, 40) : rnd(-60, -10), false);
    if (TYPE === 'bokeh' || TYPE === 'braises') p.y = rnd(H * 0.3, H + 30);
    if (premiers) { p.y = rnd(0, H); p.vie = TYPE === 'braises' || TYPE === 'bokeh' ? rnd(0, p.duree * 0.5) : 0; }
    return p;
  }
  function eclat(x, y, n, tourbillon) {
    for (var i = 0; i < n; i++) {
      var p = nait(x, y, true);
      if (tourbillon) { var ang = Math.atan2(p.vy, p.vx) + Math.PI / 2, v = Math.hypot(p.vx, p.vy); p.vx = Math.cos(ang) * v * 1.6; p.vy = Math.sin(ang) * v * 1.6; p.tour = { x: x, y: y }; }
      parts.push(p);
    }
  }
  window.NoelEclat = eclat;
  var fixes = 0, sx0 = scrollX, sy0 = scrollY;
  function etoileFixe(x, y) {
    if (fixes >= 24) { for (var i = 0; i < parts.length; i++) if (parts[i].fixe) { parts.splice(i, 1); break; } fixes--; }
    parts.push({ x: x, y: y, vx: 0, vy: 0, r: 0, vr: 0, vie: 0, duree: 9e9, s: rnd(3.4, 4.8), fixe: true, eclat: true, c: '#fff3d6', naissance: performance.now() });
    fixes++;
    eclat(x, y, 10);
    if (window.NoelSon) window.NoelSon.phrase();
    if (SAISON.premierGeste) { SAISON.premierGeste(); SAISON.premierGeste = null; }
  }
  function bombe(x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = rnd(0, 6.3), d = Math.pow(Math.random(), 1.8) * 16;
      parts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: 0, vy: 0, r: 0, vr: 0, vie: 0, duree: rnd(160, 260), s: rnd(0.8, 2.2), peinture: true, eclat: true,
        c: Math.random() < 0.85 ? '#f2b24a' : '#ffe2a0' });
    }
  }
  var actif = true, dernier = 0;
  function boucle(t) {
    if (!actif) return;
    requestAnimationFrame(boucle);
    if (t - dernier < 30) return; /* ~33 images/s : assez pour flotter, deux fois moins cher */
    dernier = t;
    ctx.clearRect(0, 0, W, H);
    var dsx = scrollX - sx0, dsy = scrollY - sy0; sx0 = scrollX; sy0 = scrollY;
    var ciels = 0;
    for (var q = 0; q < parts.length; q++) if (!parts[q].eclat) ciels++;
    /* au départ on remplit tout ; ensuite une ou deux naissances par image, sans à-coup */
    for (var n = premiers ? MAX - ciels : Math.min(2, MAX - ciels); n > 0; n--) parts.push(ciel());
    premiers = false;
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.vie++; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      /* le vent du défilement (SAISON.vent) : on fait défiler, le ciel tourbillonne, puis retrouve sa chute */
      if (SAISON.vent && !p.eclat) {
        if (p.vy0 === undefined) { p.vy0 = p.vy; p.vr0 = p.vr; }
        p.vy += Math.max(-1.5, Math.min(1.5, dsy * 0.03)); p.vy += (p.vy0 - p.vy) * 0.05;
        if (dsy) { p.vx += (Math.random() - 0.5) * Math.min(2, Math.abs(dsy) * 0.02); p.vr += dsy * 0.0006; }
        p.vx *= 0.98; p.vr += (p.vr0 - p.vr) * 0.05;
      }
      /* ce que la main a posé (étoile, peinture, gerbe) est collé à la page : il part avec le héros */
      if (p.eclat && (dsx || dsy)) { p.x -= dsx; p.y -= dsy; if (p.tour) { p.tour.x -= dsx; p.tour.y -= dsy; } }
      if (p.tour) { var dx = p.x - p.tour.x, dy = p.y - p.tour.y; p.vx += -dy * 0.0016 - dx * 0.0009; p.vy += dx * 0.0016 - dy * 0.0009 + 0.01; }
      else if (p.eclat && !p.fixe && !p.peinture) { p.vy += TYPE === 'braises' || TYPE === 'bokeh' ? -0.01 : 0.04; p.vx *= 0.985; }
      else if (TYPE !== 'braises' && TYPE !== 'bokeh') p.vx += Math.sin((t / 1600) + p.y / 90) * 0.004;
      var hors = p.y > H + 60 || p.y < -80 || p.x < -80 || p.x > W + 80;
      if (p.fixe) { if (!hors) dessine(p, t); continue; } /* une étoile allumée attend hors champ qu'on remonte */
      if (p.vie > p.duree || hors) { parts.splice(i, 1); continue; }
      dessine(p, t);
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }
  function demarre() {
    taille();
    document.body.appendChild(cv);
    addEventListener('resize', taille);
    document.addEventListener('visibilitychange', function () {
      actif = !document.hidden;
      if (actif) requestAnimationFrame(boucle);
    });
    /* le geste : le fond de la page répond au doigt, jamais un lien ni un champ.
       Trois façons, selon le site (SAISON.geste) :
         'eclat'     la matière jaillit là où on touche ;
         'etoile'    on allume une étoile qui RESTE (24 au plus) — son ciel à soi ;
         'peinture'  on peint, doigt appuyé : une traînée de bombe d'or qui sèche. */
    var MODE = SAISON.geste || 'eclat', peint = false, dernierPeint = 0, enJeu = false;
    var horsJeu = function (t) { return t.closest && t.closest('a, button, input, select, textarea, label, summary, [role="button"], [role="radio"], dialog, iframe, video, [contenteditable], .noel-objet'); };
    document.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || horsJeu(e.target)) return;
      /* une zone de jeu (le héros) : ailleurs, on lit et on sélectionne en paix */
      if (SAISON.zone && !(e.target.closest && e.target.closest(SAISON.zone))) return;
      enJeu = !!SAISON.zone; /* sans zone de jeu déclarée, la page entière reste sélectionnable */
      if (MODE === 'etoile') { etoileFixe(e.clientX, e.clientY); return; }
      if (MODE === 'peinture') { peint = { x: e.clientX, y: e.clientY }; bombe(e.clientX, e.clientY, 14); if (SAISON.premierGeste) { SAISON.premierGeste(); SAISON.premierGeste = null; } return; }
      eclat(e.clientX, e.clientY, SAISON.eclat || 16);
      if (SAISON.premierGeste) { SAISON.premierGeste(); SAISON.premierGeste = null; }
    }, { passive: true });
    /* le geste ne doit ni surligner le titre ni traîner la photo du héros */
    ['selectstart', 'dragstart'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (enJeu) e.preventDefault(); }); });
    ['pointerup', 'pointercancel'].forEach(function (ev) { document.addEventListener(ev, function () { enJeu = false; }, { passive: true }); });
    if (MODE === 'peinture') {
      document.addEventListener('pointermove', function (e) {
        if (!peint) return;
        var t = performance.now(); if (t - dernierPeint < 14) return; dernierPeint = t;
        /* un geste vif saute des pixels : on remplit le trait entre deux positions */
        var dx = e.clientX - peint.x, dy = e.clientY - peint.y, d = Math.hypot(dx, dy), pas = Math.max(1, Math.round(d / 7));
        for (var k = 1; k <= pas; k++) bombe(peint.x + dx * k / pas, peint.y + dy * k / pas, 5);
        peint = { x: e.clientX, y: e.clientY };
      }, { passive: true });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { document.addEventListener(ev, function () { peint = false; }, { passive: true }); });
    }
    requestAnimationFrame(boucle);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarre); else demarre();
})();
