// Concepts et hooks d'un lancement : proposition par le rédacteur, corrections à la main,
// nouvelle demande d'un seul concept ou d'un seul hook, puis validation (ticket 06).
import type { Requeteur } from "./base.ts";
import { ErreurMetier } from "./erreurs.ts";
import { CONTRAINTES, LEVIERS, NB_CONCEPTS, NB_HOOKS } from "./leviers.ts";
import * as lancements from "./lancements.ts";
import { manque } from "./pieces.ts";
import { ErreurRedaction, interditsPresents, LIMITES, listerInterdits, type ConceptTexte, type Contexte, type Redacteur } from "./redaction.ts";

const INDISPONIBLE = "La rédaction par Claude n'est pas disponible ici. Ouvrez Creative Builds sur votre poste, avec Claude Code installé et connecté.";

// Une seule rédaction à la fois par lancement (un double clic ne lance pas deux appels).
const enCours = new Set<string>();

async function avecVerrou<T>(id: string, fn: () => Promise<T>): Promise<T> {
  if (enCours.has(id)) throw new ErreurMetier(409, "Une rédaction est déjà en cours pour ce lancement. Patientez.");
  enCours.add(id);
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErreurRedaction) throw new ErreurMetier(502, e.message);
    throw e;
  } finally {
    enCours.delete(id);
  }
}

export function contexte(l: any): Contexte {
  const contraintes = CONTRAINTES.filter((c) => c.cle !== "date_livraison" && c.cle !== "interdits" && l.contraintes?.[c.cle]).map((c) => ({
    libelle: c.cle === "mentions_obligatoires" ? "Mentions obligatoires (pour le texte d'annonce, pas pour les hooks)" : c.libelle,
    valeur: l.contraintes[c.cle],
  }));
  return {
    client: l.client,
    produit: l.produit,
    objectif: l.objectif,
    levier: LEVIERS[l.levier],
    recommandation: l.recommandation ?? "",
    contraintes,
    resumeMarque: l.marque?.resume ?? "",
    interdits: listerInterdits(l.contraintes?.interdits),
  };
}

async function exigerRedacteur(redacteur: Redacteur | null | undefined) {
  if (!redacteur) throw new ErreurMetier(503, INDISPONIBLE);
  const dispo = await redacteur.disponible();
  if (!dispo.ok) throw new ErreurMetier(503, dispo.message);
  return redacteur;
}

function exigerEtat(l: any, etat: string) {
  if (l.etat === etat) return;
  if (l.etat === "brouillon") throw new ErreurMetier(409, "Les concepts n'ont pas encore été proposés pour ce lancement.");
  if (etat === "brouillon") throw new ErreurMetier(409, "Les concepts ont déjà été proposés pour ce lancement.");
  throw new ErreurMetier(409, "Les concepts et les hooks sont validés : ils ne se modifient plus.");
}

const rang = (v: string, max: number) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new ErreurMetier(404, "Concept ou hook introuvable");
  return n;
};

// Lecture, avec les mots interdits repérés dans chaque texte.
export async function lister(base: Requeteur, id: string) {
  const l = await lancements.lire(base, id);
  const interdits = listerInterdits(l.contraintes?.interdits);
  const c = await base.query("SELECT rang, motivation, frein, benefice, description, origine FROM creative.concepts WHERE lancement = $1 ORDER BY rang", [id]);
  const h = await base.query("SELECT concept, rang, texte, origine FROM creative.hooks WHERE lancement = $1 ORDER BY concept, rang", [id]);
  const concepts = c.rows.map((concept) => {
    const hooks = h.rows
      .filter((x) => x.concept === concept.rang)
      .map((x) => ({ rang: x.rang, texte: x.texte, origine: x.origine, interdits: interditsPresents(x.texte, interdits) }));
    const textes = [concept.motivation, concept.frein, concept.benefice, concept.description].join("\n");
    return { ...concept, hooks, interdits: interditsPresents(textes, interdits) };
  });
  return { etat: l.etat, concepts, interdits };
}

export const versTextes = (liste: Awaited<ReturnType<typeof lister>>["concepts"]): ConceptTexte[] =>
  liste.map((c) => ({ motivation: c.motivation, frein: c.frein, benefice: c.benefice, description: c.description, hooks: c.hooks.map((h) => h.texte) }));

// Brouillon → concepts proposés. Le site et le logo sont exigés avant de sortir du brouillon.
export async function proposer(base: Requeteur, redacteur: Redacteur | null | undefined, id: string) {
  return avecVerrou(id, async () => {
    const l = await lancements.lire(base, id);
    exigerEtat(l, "brouillon");
    const manquants = await manque(base, id);
    if (manquants.length) throw new ErreurMetier(409, `Ajoutez d'abord : ${manquants.join(", ").toLowerCase()}.`);
    const r = await exigerRedacteur(redacteur);
    const textes = await r.proposer(contexte(l));
    const concepts = textes.map((c, i) => ({ rang: i + 1, motivation: c.motivation, frein: c.frein, benefice: c.benefice, description: c.description }));
    const hooks = textes.flatMap((c, i) => c.hooks.map((texte, k) => ({ concept: i + 1, rang: k + 1, texte })));
    // Une seule requête : le lancement ne change d'état que si les concepts et les hooks sont enregistrés.
    const ecrit = await base.query(
      `WITH maj AS (
         UPDATE creative.lancements SET etat = 'concepts_proposes', modifie_le = now() WHERE id = $1 AND etat = 'brouillon' RETURNING id
       ), c AS (
         INSERT INTO creative.concepts (lancement, rang, motivation, frein, benefice, description, origine)
         SELECT maj.id, x.rang, x.motivation, x.frein, x.benefice, x.description, $3
         FROM maj, jsonb_to_recordset($2::jsonb) AS x(rang int, motivation text, frein text, benefice text, description text)
         RETURNING rang
       )
       INSERT INTO creative.hooks (lancement, concept, rang, texte, origine)
       SELECT maj.id, y.concept, y.rang, y.texte, $3
       FROM maj, jsonb_to_recordset($4::jsonb) AS y(concept int, rang int, texte text)
       RETURNING rang`,
      [id, JSON.stringify(concepts), r.nom, JSON.stringify(hooks)],
    );
    if (!ecrit.rows.length) throw new ErreurMetier(409, "Les concepts ont déjà été proposés pour ce lancement.");
    return lister(base, id);
  });
}

function lireChamp(corps: any, cle: keyof typeof LIMITES, libelle: string, obligatoire: boolean, champs: Record<string, string>) {
  if (corps?.[cle] === undefined) return undefined;
  const v = typeof corps[cle] === "string" ? corps[cle].trim() : "";
  if (obligatoire && !v) champs[cle] = `${libelle} ne peut pas être vide.`;
  else if (v.length > LIMITES[cle]) champs[cle] = `${libelle} dépasse ${LIMITES[cle]} caractères.`;
  return v;
}

// Correction à la main d'un concept (champs absents inchangés).
export async function modifierConcept(base: Requeteur, id: string, rangTexte: string, corps: any) {
  const n = rang(rangTexte, NB_CONCEPTS);
  exigerEtat(await lancements.lire(base, id), "concepts_proposes");
  const champs: Record<string, string> = {};
  const v = {
    motivation: lireChamp(corps, "motivation", "La motivation", true, champs),
    frein: lireChamp(corps, "frein", "Le frein", true, champs),
    benefice: lireChamp(corps, "benefice", "Le bénéfice", true, champs),
    description: lireChamp(corps, "description", "La description", false, champs),
  };
  if (Object.keys(champs).length) throw new ErreurMetier(400, "Certains champs sont à corriger.", champs);
  await oublierVideos(base, id, n);
  await base.query(
    `UPDATE creative.concepts SET motivation = coalesce($3, motivation), frein = coalesce($4, frein), benefice = coalesce($5, benefice),
       description = coalesce($6, description), origine = 'main', modifie_le = now()
     WHERE lancement = $1 AND rang = $2 AND EXISTS (SELECT 1 FROM creative.lancements WHERE id = $1 AND etat = 'concepts_proposes')`,
    [id, n, v.motivation ?? null, v.frein ?? null, v.benefice ?? null, v.description ?? null],
  );
  return lister(base, id);
}

export async function modifierHook(base: Requeteur, id: string, conceptTexte: string, rangTexte: string, corps: any) {
  const c = rang(conceptTexte, NB_CONCEPTS);
  const k = rang(rangTexte, NB_HOOKS);
  exigerEtat(await lancements.lire(base, id), "concepts_proposes");
  const champs: Record<string, string> = {};
  const texte = lireChamp({ hook: corps?.texte ?? "" }, "hook", "Le hook", true, champs);
  if (Object.keys(champs).length) throw new ErreurMetier(400, champs.hook, champs);
  await oublierVideos(base, id, c, k);
  await base.query(
    `UPDATE creative.hooks SET texte = $4, origine = 'main', modifie_le = now()
     WHERE lancement = $1 AND concept = $2 AND rang = $3 AND EXISTS (SELECT 1 FROM creative.lancements WHERE id = $1 AND etat = 'concepts_proposes')`,
    [id, c, k, texte],
  );
  return lister(base, id);
}

// Les vidéos d'un concept (ou d'un seul hook) changé ne lui correspondent plus : elles sont à refaire.
// Les fichiers MP4 restent dans le dossier du lancement, seule la ligne disparaît.
async function oublierVideos(base: Requeteur, id: string, concept: number, hook?: number) {
  if (hook) await base.query("DELETE FROM creative.motions WHERE lancement = $1 AND concept = $2 AND hook = $3", [id, concept, hook]);
  else await base.query("DELETE FROM creative.motions WHERE lancement = $1 AND concept = $2", [id, concept]);
}

export const MAX_CONSIGNE_CONCEPT = 500;

// Nouveau concept (et ses hooks) à un rang ; les autres concepts ne bougent pas.
// consigne : ce que le créateur attend du nouveau concept (facultatif).
export async function redemanderConcept(base: Requeteur, redacteur: Redacteur | null | undefined, id: string, rangTexte: string, consigneBrute?: unknown) {
  const n = rang(rangTexte, NB_CONCEPTS);
  if (consigneBrute !== undefined && consigneBrute !== null && typeof consigneBrute !== "string") throw new ErreurMetier(400, "Consigne illisible.");
  const consigne = (consigneBrute ?? "").trim();
  if (consigne.length > MAX_CONSIGNE_CONCEPT) throw new ErreurMetier(400, `La consigne dépasse ${MAX_CONSIGNE_CONCEPT} caractères.`);
  return avecVerrou(id, async () => {
    const l = await lancements.lire(base, id);
    exigerEtat(l, "concepts_proposes");
    const r = await exigerRedacteur(redacteur);
    const actuels = await lister(base, id);
    const nouveau = await r.redemanderConcept(contexte(l), n, versTextes(actuels.concepts), consigne);
    await oublierVideos(base, id, n);
    await base.query(
      `WITH c AS (
         UPDATE creative.concepts SET motivation = $3, frein = $4, benefice = $5, description = $6, origine = $7, modifie_le = now()
         WHERE lancement = $1 AND rang = $2 AND EXISTS (SELECT 1 FROM creative.lancements WHERE id = $1 AND etat = 'concepts_proposes')
         RETURNING rang
       )
       UPDATE creative.hooks AS h SET texte = y.texte, origine = $7, modifie_le = now()
       FROM c, jsonb_to_recordset($8::jsonb) AS y(rang int, texte text)
       WHERE h.lancement = $1 AND h.concept = c.rang AND h.rang = y.rang`,
      [id, n, nouveau.motivation, nouveau.frein, nouveau.benefice, nouveau.description, r.nom, JSON.stringify(nouveau.hooks.map((texte, k) => ({ rang: k + 1, texte })))],
    );
    return lister(base, id);
  });
}

export async function redemanderHook(base: Requeteur, redacteur: Redacteur | null | undefined, id: string, conceptTexte: string, rangTexte: string) {
  const c = rang(conceptTexte, NB_CONCEPTS);
  const k = rang(rangTexte, NB_HOOKS);
  return avecVerrou(id, async () => {
    const l = await lancements.lire(base, id);
    exigerEtat(l, "concepts_proposes");
    const r = await exigerRedacteur(redacteur);
    const actuels = versTextes((await lister(base, id)).concepts);
    const texte = await r.redemanderHook(contexte(l), c, actuels[c - 1], k);
    await oublierVideos(base, id, c, k);
    await base.query(
      `UPDATE creative.hooks SET texte = $4, origine = $5, modifie_le = now()
       WHERE lancement = $1 AND concept = $2 AND rang = $3 AND EXISTS (SELECT 1 FROM creative.lancements WHERE id = $1 AND etat = 'concepts_proposes')`,
      [id, c, k, texte, r.nom],
    );
    return lister(base, id);
  });
}

// Concepts proposés → validés. Un mot interdit est signalé, pas bloquant : le créateur décide.
export async function valider(base: Requeteur, id: string) {
  exigerEtat(await lancements.lire(base, id), "concepts_proposes");
  const { concepts } = await lister(base, id);
  const complet = concepts.length === NB_CONCEPTS && concepts.every((c) => c.motivation && c.frein && c.benefice && c.hooks.length === NB_HOOKS && c.hooks.every((h) => h.texte));
  if (!complet) throw new ErreurMetier(409, "Chaque concept doit avoir sa motivation, son frein, son bénéfice et ses hooks avant la validation.");
  const r = await base.query("UPDATE creative.lancements SET etat = 'concepts_valides', modifie_le = now() WHERE id = $1 AND etat = 'concepts_proposes' RETURNING id", [id]);
  if (!r.rows.length) throw new ErreurMetier(409, "Ce lancement a changé entre-temps. Rechargez la page.");
  return lancements.lire(base, id);
}

// Concepts validés → proposés, pour changer un concept ou un hook après coup. Refusé pendant la production
// des vidéos ; les vidéos déjà faites restent, sauf celles d'un concept ou d'un hook ensuite changé.
export async function rouvrir(base: Requeteur, id: string) {
  exigerEtat(await lancements.lire(base, id), "concepts_valides");
  const r = await base.query(
    `UPDATE creative.lancements SET etat = 'concepts_proposes', modifie_le = now()
     WHERE id = $1 AND etat = 'concepts_valides'
       AND NOT EXISTS (SELECT 1 FROM creative.motions WHERE lancement = $1 AND etat IN ('en_attente', 'scenario', 'rendu'))
     RETURNING id`,
    [id],
  );
  if (!r.rows.length) throw new ErreurMetier(409, "Des vidéos sont en cours de production : attendez qu'elles soient finies pour rouvrir les concepts.");
  return lancements.lire(base, id);
}

// Concepts proposés → brouillon : les propositions sont effacées et les réglages se modifient de nouveau.
export async function abandonner(base: Requeteur, id: string) {
  exigerEtat(await lancements.lire(base, id), "concepts_proposes");
  await base.query(
    `WITH maj AS (UPDATE creative.lancements SET etat = 'brouillon', modifie_le = now() WHERE id = $1 AND etat = 'concepts_proposes' RETURNING id)
     DELETE FROM creative.concepts USING maj WHERE creative.concepts.lancement = maj.id`,
    [id],
  );
  return lancements.lire(base, id);
}

// Images de référence (ticket 08) : fermées tant que les concepts et les hooks ne sont pas validés.
export async function ouvrirReferences(base: Requeteur, id: string) {
  const l = await lancements.lire(base, id);
  if (l.etat === "brouillon" || l.etat === "concepts_proposes") throw new ErreurMetier(409, "Validez d'abord les concepts et les hooks.");
  throw new ErreurMetier(501, "Les images de référence arrivent avec la prochaine version.");
}
