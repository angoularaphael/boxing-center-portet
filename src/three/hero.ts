import * as THREE from "three";
import { themeColors } from "../theme";

/**
 * « Entrer dans l'arène » hero.
 * A storm of bronze dust ignites under a spotlight and coalesces into the
 * Boxing Center crest (particles sampled from the real logo), then shimmers
 * while embers drift upward. Colour tracks the active theme. Bloom = glow.
 * Pauses when off-screen / tab hidden; static under reduced-motion.
 */
export async function initHero(container: HTMLElement) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* SEUL MODULE DU DEPOT SANS try/catch (corrige le 24/08/2026). world,
     portal, ring, forge, showcase et gate-ring entourent tous leur
     renderer. Ici, un contexte refuse — frequent sur iOS quand la
     memoire manque — ne faisait pas rater le hero : il faisait rater le
     montage entier, sur le premier ecran. On sort proprement, et le CSS
     prend le relais via html.no-webgl. */
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    document.documentElement.classList.add("no-webgl");
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 760 ? 1.5 : 2)); // <760px : la nettete d'un fond ne vaut pas 78% de pixels en plus
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const getThemeColorsForDarkScene = () => {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    if (isLight) {
      return {
        accent: "#aebccf",
        accent2: "#7f8ca3",
        energy: "#c3cdda",
        bg: "#0a1020",
      };
    }
    return themeColors();
  };
  let cols = getThemeColorsForDarkScene();
  const C = (h: string) => new THREE.Color(h);
  scene.fog = new THREE.FogExp2(C("#08090c"), 0.04);

  // ---------- sample the crest into target points ----------
  const targets = await sampleLogo("/logo-1100.png", 3200, 6.2);
  /* Le rideau attend ce signal. C'est ici, et pas avant, que le hero a de
     quoi dessiner son mot-symbole : le logo est chargé, les 3 200 points
     sont calculés. Entrer avant, c'est entrer sur un écran vide. */
  try { window.dispatchEvent(new Event("bcp:hero-pret")); } catch {}
  const N = targets.length / 3;
  /* La hauteur REELLE de la crete, lue dans les points plutot que devinee :
     le mot-symbole change (une ligne en plus, une police differente) et une
     constante ecrite a la main devient fausse en silence. */
  let crestH = 1;
  {
    let yMin = Infinity, yMax = -Infinity;
    for (let i = 1; i < targets.length; i += 3) {
      if (targets[i] < yMin) yMin = targets[i];
      if (targets[i] > yMax) yMax = targets[i];
    }
    crestH = yMax - yMin || 1;
  }

  const pos = new Float32Array(N * 3);
  const origin = new Float32Array(N * 3);
  const delay = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    // scatter origin in a wide shell
    const r = 7 + Math.random() * 9;
    const a = Math.random() * Math.PI * 2;
    const b = Math.acos(2 * Math.random() - 1);
    origin[i * 3] = r * Math.sin(b) * Math.cos(a);
    origin[i * 3 + 1] = r * Math.sin(b) * Math.sin(a);
    origin[i * 3 + 2] = r * Math.cos(b) - 3;
    pos[i * 3] = origin[i * 3];
    pos[i * 3 + 1] = origin[i * 3 + 1];
    pos[i * 3 + 2] = origin[i * 3 + 2];
    delay[i] = Math.random() * 0.35;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const crestMat = new THREE.PointsMaterial({
    color: C(cols.accent),
    size: 0.05,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const crest = new THREE.Points(geo, crestMat);
  scene.add(crest);

  // ---------- embers (spread across the full-bleed hero canvas) ----------
  const E = 280;
  const ePos = new Float32Array(E * 3);
  const eVel = new Float32Array(E);
  for (let i = 0; i < E; i++) {
    ePos[i * 3] = (Math.random() - 0.5) * 20;
    ePos[i * 3 + 1] = (Math.random() - 0.5) * 13;
    ePos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 2;
    eVel[i] = 0.004 + Math.random() * 0.012;
  }
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute("position", new THREE.BufferAttribute(ePos, 3));
  const eMat = new THREE.PointsMaterial({
    color: C(cols.accent2), size: 0.04, transparent: true, opacity: 0.45,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const embers = new THREE.Points(eGeo, eMat);
  scene.add(embers);

  // ---------- bloom ----------
  const mobile = window.innerWidth < 760;
  let composer: any = null;
  if (!mobile) {
    try {
      const { EffectComposer } = await import("three/addons/postprocessing/EffectComposer.js");
      const { RenderPass } = await import("three/addons/postprocessing/RenderPass.js");
      const { UnrealBloomPass } = await import("three/addons/postprocessing/UnrealBloomPass.js");
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      // softer bloom on phones so the wordmark stays crisp (not a glow blob)
      const bloomStrength = window.innerWidth < 760 ? 0.5 : 1.25;
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), bloomStrength, 0.75, 0.08));
    } catch { composer = null; }
  }

  /* La position du texte À SA PLACE, sans les transformations : le hero
     arrive par un fondu ([data-reveal], translateY(28px)) et une mesure prise
     pendant le fondu plaçait le bas de la crête 28 px trop bas — « PORTET »
     passait sous l'accroche dès que le bloc d'appel grandissait (billet de
     Noël, 14/12). On additionne les offsetTop, que le transform ne touche pas. */
  /* …et mesurée depuis le HAUT DU CANEVAS, pas de la fenêtre : la bande de
     Noël décale le hero de 38 px, et toutes les mesures se faussaient d'autant. */
  const hautSansTransform = (el: HTMLElement) => {
    let y = 0;
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
    let y0 = 0;
    for (let n: HTMLElement | null = container; n; n = n.offsetParent as HTMLElement | null) y0 += n.offsetTop;
    return y - y0;
  };

  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // fit the crest to the viewport width (so it never overflows on mobile)
    const visH = 2 * 9 * Math.tan((camera.fov * Math.PI) / 360);
    const visW = visH * camera.aspect;
    // full-bleed canvas: wordmark upper, slightly smaller + lower so the top clears the nav
    const aspect = w / h;

    /* PAS DE SEUIL. Le 25/08, la bascule `w < 760` faisait passer le
       mot-symbole de 41 % a 59 % de la largeur pour UN pixel d'ecart — et
       toute tablette sous 760 px (un iPad Mini portrait fait 744 pt) recevait
       la taille prevue pour un telephone : 73 % de la largeur. On interpole
       desormais entre les deux extremes, qui eux ne bougent pas : 82 % a
       375 px (gagnes le 24/08, le nom du club n'existe QUE dans ce canvas),
       46 % a 1024 px et au-dela. Chaque largeur recoit ce qui lui va. */
    const t = Math.min(1, Math.max(0, (w - 375) / (1024 - 375)));
    /* Noël (Eddy, 15/12) : la ligne de boutons quitte le héros, le mot-symbole prend sa place —
       60 % de la largeur au lieu de 46 % sur ordinateur, 88 % au lieu de 82 % au téléphone.
       Les deux garanties plus bas le ramènent s'il ne tient pas entre la barre et le texte. */
    const noel = document.documentElement.hasAttribute("data-noel");
    const partLargeur = noel ? 0.82 + (0.6 - 0.82) * t : 0.82 + (0.46 - 0.82) * t;
    let s = (visW * partLargeur) / 7.0;
    let py = (0.20 + (0.26 - 0.20) * t) * visH;
    if (aspect > 1.95) { s *= 0.86; py = 0.31 * visH; }  // ecrans larges et courts

    /* LA GARANTIE. Des constantes bien choisies finissent toujours par
       rencontrer un ecran qu'on n'avait pas prevu. On lit donc la position
       REELLE du texte du hero et on reduit l'echelle tant que le bas de la
       crete n'est pas a 24 px au-dessus. Une mesure ne se trompe pas d'ecran. */
    const hook = document.querySelector(".hero__hook") as HTMLElement | null;
    if (hook) {
      const hautTexte = hautSansTransform(hook);
      if (hautTexte > 0) {
        const limiteMonde = (0.5 - (hautTexte - 24) / h) * visH;   // en unites, depuis le centre
        for (let garde = 0; garde < 24; garde++) {
          const basCrete = py - (crestH * s) / 2;
          if (basCrete >= limiteMonde) break;
          s *= 0.94;
        }
      }
    }
    /* LA GARANTIE DU HAUT (19/09). Celle du bas existait ; rien ne tenait le
       HAUT, et sur une fenêtre large et basse le mot-symbole passait sous la
       barre (capture d'Eddy). Même méthode : on lit le bas réel de la barre
       (offsetHeight : insensible à sa disparition au défilement), on réduit
       si la bande entre la barre et le texte est trop courte, puis on cale. */
    {
      const barre = document.getElementById("nav");
      /* depuis le haut du canevas : la bande de Noël pousse la barre ET le hero (14/12) */
      const basBarre = (barre ? barre.offsetHeight : 72) + 14;
      const limiteHaute = (0.5 - basBarre / h) * visH;
      const accroche = document.querySelector(".hero__hook") as HTMLElement | null;
      const hautAccroche = accroche ? hautSansTransform(accroche) : 0;
      const limiteBasse = hautAccroche > 0 ? (0.5 - (hautAccroche - 24) / h) * visH : -visH / 2;
      const bande = limiteHaute - limiteBasse;
      if (bande > 0 && crestH * s > bande) s = bande / crestH;
      /* À L'ÉCRAN, le centre de la crête n'est pas à py mais à 0,6 × py : la
         caméra regarde (0, py × 0,4, 0), ce qui descend toute la scène d'autant.
         Sans ce facteur, « PORTET » passait sous l'accroche (capture 1000 × 470).
         On cale donc le centre VU, puis on revient à la position du monde. Le
         bas passe en dernier : le texte du hero doit toujours rester lisible. */
      const VU = 0.6;
      let centre = py * VU;
      centre = Math.min(centre, limiteHaute - (crestH * s) / 2);
      centre = Math.max(centre, limiteBasse + (crestH * s) / 2);
      py = centre / VU;
    }
    crest.scale.setScalar(s);
    crest.position.y = py;
    // KEY: point sprite size must track the crest scale, else a small crest packs
    // fixed-size points into a bloomed blob. 0.0575*s ≈ 0.05 at desktop scale.
    crestMat.size = 0.0575 * s;
  }
  resize();
  window.addEventListener("resize", resize);
  /* Le bloc de texte du hero change de hauteur APRÈS le premier calage
     (polices chargées, billet de Noël, bande refermée) : la crête se recale
     sur la mesure réelle, sans attendre un redimensionnement de fenêtre. */
  const blocTexte = document.querySelector(".hero__inner");
  if (blocTexte && "ResizeObserver" in window) new ResizeObserver(() => resize()).observe(blocTexte);

  const tgt = { x: 0, y: 0 };
  const onMove = (e: MouseEvent) => {
    tgt.x = (e.clientX / window.innerWidth - 0.5) * 2;
    tgt.y = (e.clientY / window.innerHeight - 0.5) * 2;
  };
  window.addEventListener("pointermove", onMove);

  const onTheme = () => {
    cols = getThemeColorsForDarkScene();
    crestMat.color.set(cols.accent);
    eMat.color.set(cols.accent2);
  };
  window.addEventListener("themechange", onTheme);

  let visible = true;
  new IntersectionObserver((es) => (visible = es[0].isIntersecting), { threshold: 0 }).observe(container);

  const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  /* L'horloge NE DÉMARRE PAS toute seule. Tout le reste est déjà prêt
     derrière le rideau — logo chargé, 3 200 points calculés, particules
     posées à leur origine dispersée — mais tant qu'elle ne tourne pas,
     getElapsedTime() rend 0 et rien ne bouge. Elle part au clic sur
     « Entrer sur le ring » : le visiteur voit alors le mot-symbole SE
     FORMER devant lui, en 2,6 s. C'est le moment qui accroche, et il ne
     vaut que s'il n'a pas déjà eu lieu derrière le rideau.
     Sans rideau (visiteur qui revient dans la session), elle part tout de
     suite : lui a déjà vu la scène. */
  const clock = new THREE.Clock(false);
  const FORM = reduced ? 0.001 : 2.6; // seconds to assemble the crest
  const posAttr = geo.getAttribute("position") as THREE.BufferAttribute;

  let raf = 0;
  let verrouille = false;
  function frame() {
    if (!container.isConnected) {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("themechange", onTheme);
      geo.dispose();
      crestMat.dispose();
      eGeo.dispose();
      eMat.dispose();
      composer?.dispose();
      renderer.dispose();
      return;
    }
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    /* L'horloge ne part QUE quand le rideau est tombé. On le vérifie à
       chaque image plutôt qu'une fois au montage : l'ordre de démarrage
       n'est pas le même en développement et en production, et une décision
       prise trop tôt faisait se former le mot-symbole DERRIÈRE le rideau —
       le visiteur ratait alors le seul moment qui accroche. html.gated est
       posé par initEnterGate et retiré à l'entrée : c'est la vérité. */
    if (!clock.running && !document.documentElement.classList.contains("gated")) {
      clock.start();
      /* les particules partent : le whoosh (audio.ts), et la fenêtre du
         mot-symbole s'ouvre (main.ts) */
      try { window.dispatchEvent(new Event("bcp:crest-debut")); } catch {}
    }
    if (!clock.running) return;   // rideau encore là : les particules restent éparpillées
    const t = clock.getElapsedTime();
    if (!verrouille && t >= FORM) {
      verrouille = true;
      /* le mot se verrouille : le boom, et les scènes 3D peuvent se monter */
      try { window.dispatchEvent(new Event("bcp:crest")); } catch {}
    }

    // assemble
    const arr = posAttr.array as Float32Array;
    let dirty = false;
    if (t < FORM + 0.5) {
      for (let i = 0; i < N; i++) {
        const p = ease((t - delay[i]) / FORM);
        const j = i * 3;
        arr[j] = origin[j] + (targets[j] - origin[j]) * p;
        arr[j + 1] = origin[j + 1] + (targets[j + 1] - origin[j + 1]) * p;
        arr[j + 2] = origin[j + 2] + (targets[j + 2] - origin[j + 2]) * p;
      }
      dirty = true;
    } else if (!reduced) {
      // gentle shimmer once formed
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        arr[j + 2] = targets[j + 2] + Math.sin(t * 1.5 + targets[j] * 2) * 0.04;
      }
      dirty = true;
    }
    if (dirty) posAttr.needsUpdate = true;

    if (!reduced) {
      const e = (eGeo.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < E; i++) {
        e[i * 3 + 1] += eVel[i];
        if (e[i * 3 + 1] > 6.5) e[i * 3 + 1] = -6.5;
      }
      (eGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      crest.rotation.y = Math.sin(t * 0.18) * 0.08;
    }

    camera.position.x += (tgt.x * 0.7 - camera.position.x) * 0.04;
    camera.position.y += (-tgt.y * 0.4 - camera.position.y) * 0.04;
    camera.lookAt(0, crest.position.y * 0.4, 0);

    if (composer) composer.render();
    else renderer.render(scene, camera);
  }
  frame();
}

/** Rasterise the logo and return centred 3D point targets from opaque pixels. */
async function sampleLogo(url: string, want: number, worldW: number): Promise<Float32Array> {
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    /* PAS de crossOrigin. L'image vient de la MÊME origine : le canvas
       n'est donc pas contaminé et getImageData continue de fonctionner. En
       revanche crossOrigin crée une entrée de cache SÉPARÉE de celle du
       <img> du rideau — le même fichier partait deux fois. Mesuré au
       navigateur : 814 Ko x 2 sur les 2,0 Mo du premier chargement, pour un
       seul logo. Le fichier logo.png n'est pas modifié : seul le nombre de
       requêtes change. */
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = url;
  });
  try {
    if ((document as any).fonts?.ready) await (document as any).fonts.ready;
  } catch {}
  // compose the full wordmark: the "BOXING CENTER" logo + "PORTET" beneath it
  const W = 440;
  const logoH = Math.round((img.height / img.width) * W);
  const gap = Math.round(W * 0.045);
  const portetH = Math.round(W * 0.16);
  const H = logoH + gap + portetH;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.drawImage(img, 0, 0, W, logoH);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  try {
    (ctx as any).letterSpacing = Math.round(portetH * 0.3) + "px";
  } catch {}
  ctx.font = `700 ${portetH}px "Oswald", "Arial Narrow", sans-serif`;
  ctx.fillText("PORTET", W / 2 + Math.round(portetH * 0.15), logoH + gap);
  const data = ctx.getImageData(0, 0, W, H).data;

  const pts: number[] = [];
  const worldH = (H / W) * worldW;
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (data[(y * W + x) * 4 + 3] > 130) {
        pts.push(((x / W) - 0.5) * worldW, -((y / H) - 0.5) * worldH, (Math.random() - 0.5) * 0.3);
      }
    }
  }
  // thin down to ~want points
  const total = pts.length / 3;
  const step = Math.max(1, Math.floor(total / want));
  const out: number[] = [];
  for (let i = 0; i < total; i += step) out.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
  return new Float32Array(out);
}
