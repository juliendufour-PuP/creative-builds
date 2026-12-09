// Démarrage de Creative Builds : un port local et un port identifié.
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { creerBase, baseAbsente } from "./base.ts";
import { creerApplication } from "./application.ts";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dossierWeb = path.join(RACINE, "web");
const HOTE = process.env.HOTE ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 8080);
const PORT_IDENTIFIE = Number(process.env.PORT_IDENTIFIE ?? 8081); // Jamais publié : seul le proxy de connexion Google le joint.

const url = process.env.DATABASE_URL;
if (!url) console.warn("DATABASE_URL absent : l'application démarre sans base.");
const base = url ? creerBase(url) : baseAbsente;

http
  .createServer(creerApplication({ base, acces: "local", dossierWeb, utilisateurLocal: process.env.CB_UTILISATEUR_LOCAL }))
  .listen(PORT, HOTE, () => console.log(`Creative Builds écoute sur http://${HOTE}:${PORT}`));
http.createServer(creerApplication({ base, acces: "google", dossierWeb })).listen(PORT_IDENTIFIE, HOTE);
