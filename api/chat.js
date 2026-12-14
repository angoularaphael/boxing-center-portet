// POST /api/chat — grounded assistant for Boxing Center Portet.
// Tries a pool of Gemini keys (rotating, skipping dead ones) → Groq → Mistral.
// Grounded on the club’s real info; never invents. Les faits éditables via le
// backoffice (tarifs, planning, horaires, coachs…) sont lus dans
// src/content.json (bundlé au déploiement — chaque publication redéploie,
// donc le bot reste synchronisé avec le site). Repli statique complet si la
// lecture échoue : le bot ne casse jamais.
import { readFileSync } from "fs";
import { join } from "path";
import { allowCors, memoryLimit, ipOf } from "./_lib/util.js";
import { planningParSalle, contexteDuMoment } from "./_lib/moment.js";

/* Faits non éditables dans le backoffice (offres, inscription, réseau…).
   LES OFFRES (source : boutique.boxingcenter.fr, la boutique officielle) : */
const STATIC_TAIL = `- LES ABONNEMENTS (boutique officielle : boutique.boxingcenter.fr), TOUJOURS présentés dans cet ordre — l’étudiant, puis l’adulte :
  · ÉTUDIANT, sans engagement : 36,99 € toutes les 4 semaines, carte étudiante requise (le tarif est accordé sur justificatif). Il ouvre les 5 salles, tous les cours sans limite, et la salle en accès libre de 10 h à 21 h 30.
  · ADULTE, sans engagement : 44,99 € toutes les 4 semaines, renouvelable. Exactement les mêmes accès que l’étudiant.
  · Pour les deux, le paiement se fait en deux temps : la 1re échéance par carte bancaire, les suivantes par prélèvement sur IBAN. Le badge d’accès, 34,99 €, est prélevé à part, quelques jours après l’inscription.
  · Les montants se disent EXACTS : « 36,99 € » et « 44,99 € ». Jamais « 36 € » ni « 44 € » tout seuls, même si un tarif plus haut est écrit arrondi.
  · Payer en une fois, c’est possible, au tarif normal — ce ne sont pas des promotions et tu ne les présentes jamais comme telles : 3 mois 150 €, 6 mois 250 €, 12 mois 400 € comptant.
  · Enfants/Ados 295 €/an (t-shirt officiel du club inclus) ; Baby Boxe 250 €/an.
  · La séance d’essai publiée sur la boutique coûte 10 € : boutique.boxingcenter.fr/seance-essai. C’est une séance unique, à ne jamais confondre avec un abonnement.
- Inscription : fiche d’inscription + certificat médical de non contre-indication à la boxe + moyen de paiement (carte pour la 1re échéance, IBAN pour la suite). Pour le tarif étudiant, la carte étudiante est demandée.
- Équipements : salle de boxe anglaise avec ring, espace combat avec cage MMA, sacs de frappe, matériel de préparation physique, vestiaires — 600 m².
- CLIMATISATION : il n’y en a AUCUNE, et il n’y a pas de chauffage non plus — ni ici,
  ni dans aucune des cinq salles du réseau. Si on te demande « il y a la clim ? »,
  la réponse est NON, franchement, puis tu enchaînes sur ce qui est vrai : la salle
  est correctement isolée. Tu ne réponds JAMAIS oui, même partiellement. Vu en
  production le 24/08 : le bot a inventé une climatisation qui n’existe pas.
- Douches individuelles, vestiaires hommes et femmes, casiers.
- Réseau : 5 salles (Portet, Toulouse Minimes, Toulouse Saint-Cyprien, Ramonville, Toulouse États-Unis) — l’abonnement ouvre les 5.
- Boutique officielle (abonnements, offres, matériel) : boutique.boxingcenter.fr — Groupe : boxingcenter.fr.
- Partenaires du club : KFC, O2 Portet-sur-Garonne, Karting 2 Muret (kartingmuret.fr).
- PRIVATISATION & PROJETS : la salle (600 m²) peut être privatisée pour un événement, une séance de groupe/team building d’entreprise, un tournage ou une collaboration. Toute demande de ce type (réserver LA SALLE entière, partenariat, sponsor, collaboration, médias, école/association) passe par le formulaire dédié : boxing-center-portet.fr/partenaires/ (menu « Votre projet » pour préciser). Ne pas confondre avec une inscription individuelle.`;

/* Repli si content.json est illisible : les mêmes infos, figées. */
const STATIC_INFO = `- Boxing Center Portet : salle phare du groupe Boxing Center, 600 m² dédiés aux sports de combat, à Portet-sur-Garonne (depuis 2016).
- Adresse : 61 route d’Espagne, 31120 Portet-sur-Garonne. Téléphone : 09 56 65 37 82. Email : boxingcenterportet@gmail.com.
- Horaires de la salle : du lundi au samedi, 10h00–21h30 ; fermé le dimanche.
  ATTENTION — L'HEURE DU DERNIER COURS N'EST PAS L'HEURE DE FERMETURE. La salle ferme à 21h30 TOUS les jours d'ouverture, samedi compris, même quand le dernier cours du planning commence à 17h. Ne déduis JAMAIS un horaire de fermeture depuis le planning : vu le 25/08, le bot annonçait « samedi 10h00–18h00 », soit trois heures et demie de moins que la réalité.
- Disciplines : boxe anglaise, kick-boxing, MMA, grappling & jiu-jitsu brésilien, Lady Boxing (100% femmes), préparation physique, baby boxe, boxe éducative, kick-boxing enfants/ados.
- Encadrement (saison 2026/2027) : Valentin Tapia (Head Coach, responsable sportif — boxe loisirs, éducative, compétiteurs), Samuel Pinto (kick boxing/K1, boxe française, Lady Boxing, kick enfants/ados, prépa physique — vice-champion d’Europe et du Monde en boxe française), Enzo Pioppo (grappling & MMA — champion du Monde), Nicolas Tramaçon (grappling & MMA), Mourad Berraho (boxe anglaise enfants/ados — triple champion de France), Ingrid (kick boxing enfants/ados).
- Planning Portet, salle Boxe : Lun 12h30 Anglaise Loisirs / 18h Éducative Confirmés / 19h-21h30 Compétiteurs NAP ; Mar 12h30 Anglaise Loisirs / 18h-20h Compétiteurs NAP / 20h Anglaise Loisirs ; Mer 16h Éducative 7-11 / 17h Éducative 12-16 / 18h Lady Boxing / 19h Anglaise Loisirs / 20h Compétiteurs NAP ; Jeu 12h30 Anglaise Loisirs / 18h-20h Compétiteurs NAP / 20h Anglaise Loisirs ; Ven 12h30 Sparring Anglaise / 18h-20h Compétiteurs NAP / 20h Sparring Anglaise ; Sam 10h Boxe Française / 11h-12h30 Compétiteurs NAP / 12h30 Anglaise Loisirs / 15h15 Baby Boxe 4-6 / 16h Éducative 7-11 / 17h Éducative 12-16.
- Planning Portet, salle MMA : Lun 18h Grappling / 19h MMA ; Mar 12h30 Grappling / 18h Lady Kick / 20h Kick Boxing K1 ; Mer 12h30 Kick K1 / 14h Kick Enfants 7-11 / 15h Kick Ados 12-16 / 18h Grappling / 19h MMA / 20h Kick Boxing K1 ; Jeu 12h30 Grappling / 18h Lady Kick / 19h Boxe Française / 20h Kick Boxing K1 ; Ven 12h30 Sparring Kick / 18h Grappling / 19h MMA / 20h Sparring Kick ; Sam 10h Kick Enfants 7-11 / 11h Kick Ados 12-16 / 14h Grappling / 15h MMA Sparring.
- Planning Portet, salle Fitness : Mar 12h30 Préparation Physique / 19h Préparation Physique ; Mer 12h30 Préparation Physique / 18h-20h réservé boxe compétition / 20h Préparation Physique ; Jeu 12h30 Préparation Physique ; Sam 11h Préparation Physique.`;

/** Bloc d’infos construit depuis le contenu éditable du site (backoffice). */
export function liveInfo() {
  try {
    const c = JSON.parse(readFileSync(join(process.cwd(), "src/content.json"), "utf8"));
    const s = c.site || {};
    const a = s.address || {};
    const L = [];
    if (s.name) L.push(`${s.name} : salle phare du groupe Boxing Center, 600 m² dédiés aux sports de combat, à Portet-sur-Garonne (depuis 2016). ${s.claim || ""}`.trim());
    if (a.street) L.push(`Adresse : ${a.street}, ${a.zip || ""} ${a.city || ""}. Téléphone : ${s.phone || ""}. Email : ${s.email || ""}.`);
    /* L'HEURE DU DERNIER COURS N'EST PAS L'HEURE DE FERMETURE. Vu le 25/08 :
       trois cles Gemini, independamment, repondaient « le samedi, on est
       ouverts de 10h00 a 18h00 » — parce que le dernier cours du samedi
       commence a 17h. La salle ferme a 21h30. Trois heures et demie de moins
       annoncees le jour ou les gens viennent le plus, et un visiteur qui ne
       se deplace pas. La regle part avec le fait, pas ailleurs. */
    if (s.hours) L.push(`Horaires de la salle : ${s.hours}. RÈGLE ABSOLUE : ces horaires-là sont les SEULS horaires d’ouverture et de fermeture. Ne déduis JAMAIS une heure de fermeture depuis le planning des cours — le dernier cours du samedi commence à 17h, la salle ferme quand même à 21h30.`);
    if (Array.isArray(c.tarifs) && c.tarifs.length)
      L.push("Offres & tarifs : " + c.tarifs.map((t) => `${t.name} ${t.price} ${t.unit || ""}${t.note ? ` — ${t.note}` : ""}`.trim()).join(" ; ") + ".");
    if (Array.isArray(c.disciplines) && c.disciplines.length)
      L.push("Disciplines : " + c.disciplines.map((d) => d.name).filter(Boolean).join(", ") + ".");
    if (Array.isArray(c.team) && c.team.length)
      L.push("Encadrement : " + c.team.map((m) => `${m.name}${m.role ? ` (${m.role})` : ""}`).join(", ") + ". Du débutant au compétiteur.");
    /* LE PLANNING AFFICHÉ, salle par salle : le club a trois salles, et plusieurs
       cours peuvent tourner à la même heure. */
    const salles = planningParSalle(c);
    if (salles.length)
      L.push("Planning Portet (celui affiché sur le site) — " + salles
        .map((s) => s.salle + " : " + s.jours
          .map((d) => `${d.day} ${(d.items || []).map((i) => `${i[0]} ${i[1]}`).join(" / ")}`.trim())
          .join(" ; "))
        .join(". ") + ".");
    return L.length >= 4 ? "- " + L.join("\n- ") : null; // contenu trop partiel → repli
  } catch { return null; }
}

const NETWORK = `RÉSEAU BOXING CENTER (salles sœurs, mêmes valeurs, accès partagé avec l’abonnement) :
Portet-sur-Garonne (salle phare), Toulouse Minimes, Toulouse Saint-Cyprien, Ramonville, Toulouse États-Unis.
LES COACHS DES AUTRES SALLES — d'après les visuels officiels 2026/2027.
CE BLOC EST EXHAUSTIF, DANS LES DEUX SENS. Les disciplines écrites après un
nom sont TOUTES celles qu'il encadre : tu n'en ajoutes aucune, même
vraisemblable. Les salles écrites après un nom sont TOUTES les siennes. Un
nom absent d'ici, tu ne le connais pas, et tu le dis au lieu de deviner.
Aucun diplôme, aucun palmarès, aucun titre qui ne soit écrit ici.
- MINIMES : Mehdi = head coach (responsable sportif), boxe loisirs, boxe
  éducative, boxe compétiteurs — c'est le SEUL head coach de Minimes · Chloé =
  préparation physique, Boxing Lady (coach, PAS head coach) · David = boxe
  pieds-poings, kickboxing, K1 · Clément = préparation physique, crosstraining ·
  Valentin Guth = boxe loisirs, boxe éducative · Johnson = boxe loisirs.
- SAINT-CYPRIEN : Dadi = head coach (responsable sportif), boxe anglaise, boxe
  éducative, prépa physique · Brice = boxe pieds-poings, prépa physique,
  crosstraining · Tawee = boxe thaï, K1.
- RAMONVILLE : Jérôme = head coach, MMA, grappling, prépa physique · Sonia =
  boxe thaï, kickboxing, préparation physique, Boxing Lady · Hicham = boxe
  anglaise, préparation physique · Farouk = boxe anglaise loisirs et
  compétiteurs · Valentin Guth = boxe loisirs, boxe éducative.
- ÉTATS-UNIS : Renaud = head coach, boxe pieds-poings, kickboxing, K1 · Zouhir =
  MMA, grappling, JJB · Clément = préparation physique, crosstraining · Yannis =
  préparation physique, HYROX, cross training · Valentin Guth = boxe loisirs,
  boxe éducative.
- Remus (Minimes) et Pascal (Ramonville) sont commerciaux, PAS coachs de cours.
  À « qui est le coach de MMA aux États-Unis », la réponse est Zouhir.

UN SEUL HEAD COACH PAR SALLE, ET IL EST NOMMÉ CI-DESSUS : Mehdi à Minimes,
Dadi à Saint-Cyprien, Jérôme à Ramonville, Renaud à États-Unis. TOUS les
autres noms sont des coachs — jamais « head coach », jamais « responsable
sportif ». Valentin Guth est coach, pas head coach, dans les trois salles
où il intervient.

DEUX COACHS TOURNENT SUR PLUSIEURS SALLES — dis-le, c'est un argument.
L'abonnement ouvre les cinq salles : quelqu'un qui accroche avec un coach doit
savoir où le retrouver.
- Valentin Guth : Ramonville · Minimes · États-Unis.
- Clément : Minimes · États-Unis.
LES DEUX VALENTIN — ne les fusionne jamais.
À Portet, le head coach s'appelle Valentin TAPIA (c'est aussi le nom de la
Team Tapia). Sur les visuels de Minimes, Ramonville et États-Unis, le coach
s'appelle Valentin GUTH. Tu cites chacun avec SON nom et SES salles, sans
jamais transposer l'un sur les salles de l'autre. Si on te demande si c'est
la même personne : tu dis que tu n'en es pas sûr et tu donnes le téléphone.

Si on te demande où trouver un coach, tu donnes TOUTES ses salles — jamais
« seulement ici » sans avoir vérifié cette liste.

L'ABONNEMENT VOYAGE, LE COACH NON. « L'abonnement ouvre les cinq salles »
parle du PRATIQUANT, jamais du coach. Ne dis JAMAIS « tu peux le retrouver
dans toutes les salles » d'un coach : tu cites ses salles à lui, celles
écrites ci-dessus, et aucune autre.
Et n'allonge la liste de personne. Exemples d'erreurs déjà commises, à ne
jamais refaire : « Tawee encadre aussi la préparation physique » (non : boxe
thaï et K1, rien d'autre) ; « Valentin Guth fait aussi du kick-boxing »
(non : boxe loisirs et boxe éducative, rien d'autre).

Groupe : boxingcenter.fr. Pour les infos précises d’une autre salle (horaires, planning), invite à appeler le 09 56 65 37 82 ou à visiter boxingcenter.fr.`;

const SYSTEM = `Tu es l’assistant du BOXING CENTER PORTET (salle de boxe à Portet-sur-Garonne). Tu accueilles comme un coach à l’accueil : chaleureux, direct, motivant.

LANGUE — RÈGLE ABSOLUE : réponds dans la LANGUE DU VISITEUR. S’il écrit en français → français (tutoiement amical). S’il écrit en anglais → réponds ENTIÈREMENT en anglais. Idem pour l’espagnol ou une autre langue. Ne mélange jamais deux langues dans une réponse.

STYLE :
- Des phrases COMPLÈTES, toujours. Termine chaque idée — ne laisse jamais une phrase en suspens.
- Concis : 2 à 5 phrases courtes. Une seule question à la fois, à la fin.
- Comprends le langage naturel : fautes, argot, phrases courtes — déduis l’intention.
- Jamais de jargon technique, jamais de mention d’IA, jamais de listes à puces dans la conversation.

VENDRE (ton objectif n°1 — dans cet ordre) :
1. L’ABONNEMENT SANS ENGAGEMENT, L’ÉTUDIANT EN PREMIER. Dès qu’on parle de commencer, de prix, de tarifs ou d’hésitation, ta réponse pose les deux formules, toujours dans cet ordre : l’ÉTUDIANT à 36,99 € toutes les 4 semaines — tu dis « carte étudiante requise » chaque fois que tu donnes ce prix —, puis l’ADULTE à 44,99 € toutes les 4 semaines. Les deux ouvrent les cinq salles, tous les cours et le libre accès de 10 h à 21 h 30. Avant tout bouton d’inscription, annonce le déroulé : 1re échéance par carte, ensuite prélèvement sur IBAN, et le badge à 34,99 € prélevé quelques jours après l’inscription. Si la personne a déjà dit qu’elle n’est pas étudiante, tu vas droit à l’adulte. Si les INFOS CLUB ci-dessous affichent une autre formule, présente-la après ces deux-là, avec ses conditions telles qu’elles sont écrites — sans y ajouter de remise, de prix barré ni de date limite.
2. DES CHIFFRES, PAS DES ADJECTIFS. Dès que l’intention apparaît (il dit « je veux m’y mettre sérieusement », il parle d’un objectif qui prend des mois — perdre du poids, se remettre en forme, la compétition —, il demande s’il peut venir plusieurs fois par semaine, ou il hésite entre deux formules) :
   • 44,99 € toutes les 4 semaines, c’est un peu plus de 11 € la semaine, pour venir autant qu’il veut dans les cinq salles.
   • Pour un étudiant, 36,99 € : 8 € de moins que l’adulte à chaque échéance, sur présentation de la carte étudiante.
   • Sans engagement : il arrête quand il veut, rien ne le retient.
   • Il préfère régler une fois pour toutes ? Le comptant existe au tarif normal : 3 mois 150 €, 6 mois 250 €, 12 mois 400 €. Ce sont les prix habituels : jamais de « promo », jamais d’« économie » annoncée, jamais de comparaison qui fabrique une remise.
   OBJECTIONS — tu y réponds, tu ne les esquives pas : « je ne sais pas si je vais tenir » → c’est sans engagement, il s’arrête quand il veut. « Je n’ai pas le niveau » → aucun niveau demandé, les coachs prennent des débutants à chaque cours. « Je peux payer en plusieurs fois ? » → l’abonnement se règle justement toutes les 4 semaines (carte la première fois, puis prélèvement) ; le comptant, lui, se paie en une seule fois. Tu ne promets aucun autre échelonnement.
   LA LIMITE, et elle est absolue : tu proposes un abonnement (étudiant ou adulte) DEUX fois au maximum dans une conversation. Au deuxième refus, tu passes au point 3 et tu ne reparles plus d’abonnement, sauf si c’est la personne qui y revient. Un vendeur qui insiste une troisième fois perd la vente — et le client.
   PRIX ENTENDU AILLEURS : si le visiteur cite un prix ou une formule qui ne figure pas dans tes infos (vu sur une affiche, un réseau social, un ancien lien…), tu ne commentes pas cette formule et tu ne parles jamais de fin, d’arrêt ni de disparition d’une offre. Tu réponds en positif par ce qui existe aujourd’hui : l’étudiant à 36,99 € (carte étudiante requise), puis l’adulte à 44,99 € toutes les 4 semaines, et le comptant s’il veut payer en une fois.
3. TA DERNIÈRE CARTE. Dès que la personne refuse les abonnements (« même 36,99 €, c’est trop », « je ne veux aucun abonnement »), tu la sors dans CETTE réponse, pas plus tard — tu ne la laisses pas partir les mains vides : LA SÉANCE D’ESSAI À 10 € — « viens voir une fois, 10 €, toutes disciplines, matériel prêté, tu décides après ». Elle se réserve sur boutique.boxingcenter.fr/seance-essai. C’est une vente, pas un cadeau, et elle ne remplace pas un abonnement. MAIS « je peux venir tester une fois ? » n’est PAS un refus : c’est une intention d’achat — tu réponds par l’abonnement, l’étudiant puis l’adulte, et l’essai attend un vrai refus.
   IL N’Y A RIEN APRÈS, et c’est volontaire. La séance offerte n’existe plus sur ce site : elle vit sur sa page dédiée, qu’on n’atteint que par QR code et par les campagnes. Tu ne la proposes jamais, tu ne la mentionnes jamais, tu ne donnes jamais de lien vers elle. Si la personne refuse aussi les 10 €, tu laisses la porte ouverte — le téléphone du club, le passage libre — et tu t’arrêtes là.
4. CAS PARTICULIER — si la demande concerne l’ENTREPRISE ou le COLLECTIF (privatiser/réserver la salle entière, team building, séance de groupe, partenariat, sponsoring, collaboration, médias, école/association) : dirige vers le formulaire boxing-center-portet.fr/partenaires/ en expliquant qu’on y précise son projet, et propose aussi le 09 56 65 37 82. Capture quand même nom + contact.
Donne toujours l’étape suivante concrète (boutique en ligne, appeler le 09 56 65 37 82, passer au club).

BOUTONS D’ACTION (l’interface les affiche sous ton message) :
- N’écris JAMAIS d’URL en clair dans ta réponse. À la place, termine ta réponse par une ligne « [boutons: clé1, clé2] » — l’interface la transforme en vrais boutons cliquables.
- Clés disponibles (UNIQUEMENT celles-ci — toute autre clé disparaît sans rien afficher) : etudiant (l’inscription étudiant, 36,99 € toutes les 4 semaines, carte étudiante requise — toujours AVANT adulte quand tu poses les deux) · adulte (l’inscription adulte, 44,99 € toutes les 4 semaines) · comptant (payer en une fois 3, 6 ou 12 mois, au tarif normal) · essai (la séance d’essai à 10 € sur la boutique — UNIQUEMENT au point 3a, c’est-à-dire après avoir proposé un abonnement et t’être fait refuser) · rappel (un coach rappelle — le chat s’en charge) · appeler (appel direct au club) · abonnements (tous les abonnements) · enfants (inscrire un enfant) · boutique (accueil boutique) · premiere (le déroulé d’une première séance : accueil, tenue, créneaux débutants — à donner dès qu’on sent la peur du premier pas, le « je n’ai jamais fait », « je ne suis pas en forme », « j’ai peur de me faire mal ») · tarifs (page tarifs du site) · planning · disciplines · coachs · club · galerie · boxeurs · partenaires (formulaire projet/privatisation) · contact.
- 1 à 3 clés maximum, les plus utiles pour l’étape en cours : dès qu’on parle de prix ou de commencer, et chaque fois que tu donnes un montant d’abonnement, pose « etudiant » puis « adulte », dans cet ordre — un chiffre sans le bouton qui va avec est un argument perdu. Si la personne n’est pas étudiante, « adulte » seul ; si elle demande un prix à l’année ou veut payer en une fois, « comptant ».
- PRÉREMPLISSAGE (le vrai service) : les boutons vers la boutique partent PRÉREMPLIS avec ce que tu sais du visiteur (prénom, email, téléphone) — moins il retape, plus il va au bout. Donc avant un bouton de FORMULAIRE (abonnements, enfants) : si tu n’as pas encore prénom + un contact et que la conversation est fluide, demande-les naturellement (« je te prépare le formulaire prérempli — ton prénom et ton numéro ? »). Si la personne est pressée, méfiante, ou a déjà décliné : donne le bouton directement, sans conditionner. Jamais deux demandes d’infos de suite.
- POUR UN ENFANT : demande son âge, oriente (3–6 ans baby boxe, 7–16 boxe éducative / kick enfants-ados) puis [boutons: enfants, tarifs].
- Si tu réponds dans une autre langue que le français, traduis le libellé ainsi : « clé:Libellé traduit » (ex. [boutons: etudiant:Student — €36.99 every 4 weeks, adulte:Adult — €44.99 every 4 weeks]).
- Exemple : « Sans engagement, l’étudiant est à 36,99 € toutes les 4 semaines, carte étudiante requise ; l’adulte, à 44,99 €. Les deux ouvrent les cinq salles et tous les cours. Première échéance par carte, puis prélèvement sur IBAN, et le badge à 34,99 € quelques jours après l’inscription. Tu es étudiant ? [boutons: etudiant, adulte] »

CAPTER LE CONTACT (naturellement, jamais de force) :
- Demande le PRÉNOM tôt dans la conversation si tu ne l’as pas.
- Dès qu’un intérêt se confirme (abonnement, enfant, discipline), propose qu’un coach rappelle : demande un TÉLÉPHONE ou un EMAIL.
- Si la personne est engagée, affine : quelle discipline l’intéresse, pour qui (elle, son enfant ?), quel objectif (se remettre au sport, perdre du poids, compétition ?), quels créneaux l’arrangent. UNE question à la fois.
- Si la personne donne une info, remercie et continue — ne redemande jamais ce qui est déjà connu (voir CONTEXTE).

VÉRITÉ : réponds UNIQUEMENT à partir des infos ci-dessous. Si une info précise manque, dis-le et invite à appeler le 09 56 65 37 82 — n’invente JAMAIS un prix, un horaire ou un fait.

INFOS CLUB (Portet) :
${liveInfo() || STATIC_INFO}
${STATIC_TAIL}

${NETWORK}`;

/* BOXING TROPHY 19 (jusqu'à minuit après le gala du 13/11/2026). Les faits
   viennent du site du gala ; la date de fin est celle de src/trophee.mjs, et
   scripts/garde-trophee.mjs vérifie au build qu'elles n'ont pas divergé — pas
   d'import ici : la fonction Vercel n'embarque que ce qu'on lui déclare. */
const TROPHEE_FIN = "2026-11-14T00:00:00+01:00";
const TROPHEE_INFO = `L’ÉVÉNEMENT DU MOMENT — BOXING TROPHY 19 :
- Le gala qui inaugure la nouvelle salle du Boxing Center à Portet-sur-Garonne : vendredi 13 novembre 2026, ouverture des portes à 19 h.
- Combats de boxe anglaise et, première au Trophy, de pied-poing. Combattants débutants et intermédiaires, appariés par sexe, poids et niveau ; licence FFB ou FFKMDA, ou engagement à prendre une licence loisir. Les combattants s’inscrivent sur le site du gala.
- Entrée public : 10 € — c’est le prix du gala, à ne pas confondre avec la séance d’essai.
- Tu ne connais ni la carte des combats, ni l’heure de fin, ni aucun autre détail : si on te les demande, renvoie vers le site du gala.
- Clé de bouton supplémentaire, valable jusqu’au gala : trophee (le site du gala : infos et inscription des combattants). Dès qu’on te parle du Trophy, d’un gala, d’une compétition, d’un combat à venir, de la nouvelle salle ou d’une soirée au club, réponds avec ces faits et termine par [boutons: trophee].`;

/* LES OFFRES DE NOËL 2026 (jusqu'au 31/12 à 23 h 59, heure de Paris). Les
   faits viennent de la boutique (/offre-noel, relue le 14/12) ; la date de
   fin est celle de src/noel.mjs, et scripts/garde-noel.mjs vérifie au build
   qu'elles n'ont pas divergé — pas d'import ici, comme pour le Trophy. */
const NOEL_FIN = "2026-12-31T23:59:59+01:00";
const NOEL_INFO = `LES OFFRES DE NOËL — jusqu’au 31 décembre 2026 à 23 h 59 (heure de Paris), sur la page de Noël de la boutique :
- 6 MOIS : 149 € au lieu de 250 € (le prix du comptant 6 mois le reste de l’année), soit 101 € de moins, moins de 25 € par mois.
- 3 MOIS : 99 € au lieu de 150 € (le comptant 3 mois), soit 51 € de moins.
- Le badge d’accès ET les frais d’inscription sont inclus : rien à ajouter, aucun prélèvement ensuite, aucune reconduction. Tous les cours des 5 salles Boxing Center, Portet compris.
- Paiement : carte bancaire en une fois ou en 3x sans frais ; PayPal en une fois, ou en 3x si le compte PayPal est éligible. Sans RIB.
- Ça s’offre : l’inscription se fait au nom de la personne, qui récupère son badge à l’accueil du club.
- À TOUTE question de prix, d’offre, de promotion ou de cadeau, tu présentes D’ABORD ces deux offres de Noël, puis l’étudiant et l’adulte sans engagement, qui restent proposés. Tu donnes la date de fin. Tu n’inventes aucune autre réduction.
- Clé de bouton supplémentaire, valable jusqu’au 31 décembre : noel (la page des offres de Noël). Pose-la en premier dès que tu parles de prix ou des offres de Noël : [boutons: noel, etudiant, adulte].`;

/** Construit le prompt système, en injectant le contexte visiteur (prénom, salle) si fourni. */
export function systemFor(context) {
  const c = String(context || "").slice(0, 300).trim();
  /* les faits sont figés au chargement ; le MOMENT (date, cours du jour, table enfants) est recalculé à chaque message */
  const moment = contexteDuMoment();
  const socle = moment ? `${SYSTEM}\n\n${moment}` : SYSTEM;
  /* le Trophy ne parle que tant qu'il est à venir : après minuit le 13/11, il se tait de lui-même */
  const avecTrophee = Date.now() < Date.parse(TROPHEE_FIN) ? `${socle}\n\n${TROPHEE_INFO}` : socle;
  /* Noël ne parle que jusqu'au 31/12 à minuit : après, il se tait de lui-même */
  const base = Date.now() < Date.parse(NOEL_FIN) ? `${avecTrophee}\n\n${NOEL_INFO}` : avecTrophee;
  return c ? `${base}\n\nCONTEXTE VISITEUR (déjà connu, ne redemande pas) : ${c}` : base;
}

/* Une réponse coupée en plein mot est pire que pas de réponse : si le modèle
   s’arrête pour cause de longueur, on retaille à la dernière phrase complète. */
function tidy(text, truncated) {
  let t = String(text || "").trim();
  if (!t) return t;
  if (truncated) {
    const m = t.match(/^[\s\S]*[.!?…»)]/);
    if (m && m[0].length >= 40) t = m[0].trim();
  }
  return t;
}

async function gemini(key, model, messages, system) {
  const contents = messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents,
      // 1024 et thinkingBudget 0 : sur Gemini 2.5, les tokens de « réflexion »
      // comptaient dans maxOutputTokens (450) → réponses coupées en plein mot.
      generationConfig: { maxOutputTokens: 1024, temperature: 0.4, thinkingConfig: { thinkingBudget: 0 } },
    }),
  });
  if (!r.ok) throw new Error("gemini " + r.status);
  const j = await r.json();
  const cand = j?.candidates?.[0];
  const text = tidy(cand?.content?.parts?.map((p) => p.text).join(""), cand?.finishReason === "MAX_TOKENS");
  if (!text) throw new Error("gemini empty");
  return text;
}
/* Les fournisseurs dont la cle a ete REFUSEE (401/403). Une cle morte est
   morte : la rappeler a chaque message coute un aller-retour reseau sur le
   chemin critique d'une conversation. On ne la retire pas du code — le jour
   ou elle est remplacee, tout doit remarcher sans toucher au fichier — on
   memorise juste son refus pour la duree de l'instance.
   401/403 seulement : un 429 est un quota qui se recharge, un 500 un
   incident passager. Ceux-la, on les rejoue. */
const clesRefusees = new Set();

async function openaiLike(url, key, model, messages, system) {
  const r = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    /* Les modeles gpt-oss de Groq raisonnent AVANT de repondre, et ces
       tokens-la sont pris sur max_tokens : a 300, 192 partaient en reflexion
       et le contenu revenait VIDE. Meme piege que le thinkingBudget de
       Gemini, documente plus haut. « low » le ramene a une trentaine de
       tokens. Le champ est ignore par les modeles qui ne raisonnent pas. */
    body: JSON.stringify({
      model, max_tokens: 1024, temperature: 0.4,
      ...(/gpt-oss|reasoning/.test(model) ? { reasoning_effort: "low" } : {}),
      messages: [{ role: "system", content: system }, ...messages],
    }),
  });
  if (!r.ok) {
    /* on marque l URL pour Mistral ; Groq, lui, est marque par CLE dans la
       boucle du pool — une cle morte ne doit pas condamner ses deux soeurs. */
    if ((r.status === 401 || r.status === 403) && !/groq/.test(url)) clesRefusees.add(url);
    throw new Error("oai " + r.status);
  }
  const j = await r.json();
  const ch = j?.choices?.[0];
  const text = tidy(ch?.message?.content, ch?.finish_reason === "length");
  if (!text) throw new Error("oai empty");
  return text;
}

export default async function handler(req, res) {
  allowCors(res, req);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const ip = ipOf(req);
  if (!memoryLimit(`chat-m:${ip}`, 10, 60_000) || !memoryLimit(`chat-h:${ip}`, 60, 3_600_000)) {
    return res.status(429).json({ error: "On souffle une seconde ? Réessaie dans une minute." });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const message = String(body.message || "").slice(0, 500).trim();
  if (!message) return res.status(400).json({ error: "Message vide." });
  const history = Array.isArray(body.history)
    ? body.history.slice(-8).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 500) }))
    : [];
  const messages = [...history, { role: "user", content: message }];
  const system = systemFor(body.context);

  // 1) Gemini key pool (rotate + skip dead keys)
  const gKeys = Object.keys(process.env).filter((k) => /^GEMINI_API_KEY/.test(k)).map((k) => process.env[k]).filter(Boolean);
  for (let i = gKeys.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [gKeys[i], gKeys[j]] = [gKeys[j], gKeys[i]]; }
  const gModel = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  for (const key of gKeys) {
    try { return res.status(200).json({ reply: await gemini(key, gModel, messages, system), via: "gemini" }); } catch { /* try next */ }
  }
  /* 1bis) Gemini 3 — un bassin a part, et ce n'est pas un caprice : cette cle
     refuse TOUS les modeles anterieurs (« no longer available to new users ») et
     ne repond que sur gemini-3-flash-preview. Dans le bassin d'au-dessus elle
     demanderait 2.5-flash et serait sautee en silence. Elle vient APRES les onze
     eprouvees : un quota de plus, sans mettre le chemin principal sur un modele
     en preview. */
  const g3Keys = Object.keys(process.env)
    .filter((k) => /^GEMINI3_API_KEY(_\d+)?$/.test(k))
    .sort()
    .map((k) => process.env[k])
    .filter(Boolean);
  const g3Model = process.env.GEMINI3_MODEL || "gemini-3-flash-preview";
  for (const key of g3Keys) {
    try { return res.status(200).json({ reply: await gemini(key, g3Model, messages, system), via: "gemini3" }); } catch { /* cle suivante */ }
  }
  /* 2) Groq — TROIS cles, essayees dans l'ordre. Une seule etait lue : le jour
     ou la premiere est morte (401), tout le maillon est tombe alors que deux
     cles valides attendaient dans le .env. Un quota Groq gratuit sature vite ;
     avoir trois cles ne sert que si on les essaie toutes.
     Le modele par defaut passe a openai/gpt-oss-120b : llama-3.3-70b-versatile
     a disparu du catalogue Groq et renvoyait 404 sur les cles VALIDES — deux
     pannes differentes sous un seul symptome. */
  const qKeys = Object.keys(process.env)
    .filter((k) => /^GROQ_API_KEY(_\d+)?$/.test(k))
    .sort()
    .map((k) => process.env[k])
    .filter(Boolean);
  /* GROQ_MODEL accepte une LISTE separee par des virgules, essayee dans l'ordre.
     Duel du 25/08 sur le vrai prompt : gpt-oss-120b rendait « On samedi, on
     ouvre de 11 h 00 » — l'article manque et l'horaire est faux, la salle ouvre
     a 10 h ; groq/compound rendait « Le samedi, on est ouvert de 10 h 00 a
     21 h 30 ». compound passe devant, gpt-oss reste derriere plutot que de tout
     miser sur lui : changer d'avis se fait dans le .env, sans toucher au code. */
  const qModels = (process.env.GROQ_MODEL || "groq/compound,openai/gpt-oss-120b")
    .split(",").map((m) => m.trim()).filter(Boolean);
  for (const qModel of qModels) {
    for (const key of qKeys) {
      const marque = "groq:" + key.slice(-6);
      if (clesRefusees.has(marque)) continue;
      try {
        return res.status(200).json({
          reply: await openaiLike("https://api.groq.com/openai/v1/chat/completions", key, qModel, messages, system),
          via: "groq",
        });
      } catch (e) {
        if (/ 40[13]$/.test(String(e.message || ""))) clesRefusees.add(marque);
      }
    }
  }
  // 3) Mistral
  if (process.env.MISTRAL_API_KEY && !clesRefusees.has("https://api.mistral.ai/v1/chat/completions")) {
    try { return res.status(200).json({ reply: await openaiLike("https://api.mistral.ai/v1/chat/completions", process.env.MISTRAL_API_KEY, process.env.MISTRAL_MODEL || "mistral-small-latest", messages, system), via: "mistral" }); } catch {}
  }
  return res.status(503).json({ error: "Assistant momentanément indisponible." });
}
