// Démarrage de Creative Builds : un port local et un port identifié.
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { creerBase, baseAbsente, type Requeteur } from "./base.ts";
import { creerApplication } from "./application.ts";
import { appliquerMigrations } from "./migrations.ts";
import { creerRedacteur } from "./redaction.ts";
import { creerMoteurClaudeCode } from "./moteur-claude-code.ts";
import { creerRendeurHyperframes } from "./rendeur-hyperframes.ts";
import { signalerInterrompues } from "./motion.ts";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dossierWeb = path.join(RACINE, "web");
const HOTE = process.env.HOTE ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 8080);
// Données du poste : .donnees/ du dépôt par défaut, ou CB_DONNEES (le lanceur les range dans le profil de la personne,
// pour qu'une nouvelle version de l'application ne les efface pas).
const DONNEES = process.env.CB_DONNEES ?? path.join(RACINE, ".donnees");
const dossierFichiers = process.env.CB_DOSSIER_FICHIERS ?? path.join(DONNEES, "fichiers");
// Jamais publié : seul le proxy de connexion Google le joint. « aucun » (poste d'un créateur) : pas de port identifié.
const PORT_IDENTIFIE = process.env.PORT_IDENTIFIE === "aucun" ? null : Number(process.env.PORT_IDENTIFIE ?? 8081);

// Sans DATABASE_URL (poste) : base embarquée dans le dossier des données, migrations appliquées au démarrage.
async function ouvrirBase(): Promise<Requeteur> {
  const url = process.env.DATABASE_URL;
  if (url) return creerBase(url);
  try {
    const { creerBaseLocale } = await import("./base-locale.ts");
    const locale = await creerBaseLocale(path.join(DONNEES, "pglite"));
    const appliquees = await appliquerMigrations(locale);
    console.log(`Base embarquée (${DONNEES})${appliquees.length ? `, migrations : ${appliquees.join(", ")}` : ""}.`);
    return locale;
  } catch (e) {
    console.warn("DATABASE_URL absent et base embarquée indisponible :", (e as Error).message);
    return baseAbsente;
  }
}

const base = await ouvrirBase();

// Rédaction par le Claude Code du poste (abonnement de la personne qui utilise l'application).
// CB_REDACTION=aucune la coupe (conteneur du VPS). Elle n'est jamais branchée sur le port identifié par Google.
const redacteur = process.env.CB_REDACTION === "aucune" ? null : creerRedacteur(creerMoteurClaudeCode());
// Vidéos de motion design rendues par HyperFrames sur le poste (même règle que la rédaction).
const rendeur = redacteur ? creerRendeurHyperframes() : null;
const modeleMotion = process.env.CB_MODELE_MOTION ?? "sonnet";
await signalerInterrompues(base).catch(() => {});

http
  .createServer(creerApplication({ base, acces: "local", dossierWeb, dossierFichiers, utilisateurLocal: process.env.CB_UTILISATEUR_LOCAL, redacteur, rendeur, modeleMotion }))
  .listen(PORT, HOTE, () => console.log(`Creative Builds écoute sur http://${HOTE}:${PORT}`));
if (PORT_IDENTIFIE !== null) {
  http.createServer(creerApplication({ base, acces: "google", dossierWeb, dossierFichiers, domaineAdresses: process.env.CB_DOMAINE_ADRESSES || undefined })).listen(PORT_IDENTIFIE, HOTE);
}
