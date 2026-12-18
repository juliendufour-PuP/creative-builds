// Démarrage de Creative Builds : un port local et un port identifié.
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { creerBase, baseAbsente, type Requeteur } from "./base.ts";
import { creerApplication } from "./application.ts";
import { appliquerMigrations } from "./migrations.ts";
import { creerRedacteur } from "./redaction.ts";
import { creerMoteurClaudeCode } from "./moteur-claude-code.ts";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dossierWeb = path.join(RACINE, "web");
const HOTE = process.env.HOTE ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 8080);
const dossierFichiers = process.env.CB_DOSSIER_FICHIERS ?? path.join(RACINE, ".donnees", "fichiers");
const PORT_IDENTIFIE = Number(process.env.PORT_IDENTIFIE ?? 8081); // Jamais publié : seul le proxy de connexion Google le joint.

// Sans DATABASE_URL (poste de développement) : base embarquée dans .donnees/, migrations appliquées au démarrage.
async function ouvrirBase(): Promise<Requeteur> {
  const url = process.env.DATABASE_URL;
  if (url) return creerBase(url);
  try {
    const { creerBaseLocale } = await import("./base-locale.ts");
    const locale = await creerBaseLocale(path.join(RACINE, ".donnees", "pglite"));
    const appliquees = await appliquerMigrations(locale);
    console.log(`Base embarquée de développement (.donnees/)${appliquees.length ? `, migrations : ${appliquees.join(", ")}` : ""}.`);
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

http
  .createServer(creerApplication({ base, acces: "local", dossierWeb, dossierFichiers, utilisateurLocal: process.env.CB_UTILISATEUR_LOCAL, redacteur }))
  .listen(PORT, HOTE, () => console.log(`Creative Builds écoute sur http://${HOTE}:${PORT}`));
http.createServer(creerApplication({ base, acces: "google", dossierWeb, dossierFichiers, domaineAdresses: process.env.CB_DOMAINE_ADRESSES || undefined })).listen(PORT_IDENTIFIE, HOTE);
