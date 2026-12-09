// Outils des tests d'API : une application sur un port libre, avec une base embarquée en mémoire,
// un dossier de fichiers temporaire et un faux lecteur de site.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { creerApplication, type Acces } from "./application.ts";
import { creerBaseLocale } from "./base-locale.ts";
import { appliquerMigrations } from "./migrations.ts";
import type { Lecteur } from "./lecture-site.ts";

const DOSSIER_WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

export async function demarrerEssai(acces: Acces = "local", lecteur?: Lecteur) {
  const base = await creerBaseLocale();
  await appliquerMigrations(base);
  const dossierFichiers = await mkdtemp(path.join(os.tmpdir(), "creative-builds-essai-"));
  const serveur = http.createServer(creerApplication({ base, acces, dossierWeb: DOSSIER_WEB, dossierFichiers, utilisateurLocal: "poste-local", lecteur }));
  await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  const appeler = async (methode: string, chemin: string, corps?: unknown, entetes: Record<string, string> = {}) => {
    const r = await fetch(url + chemin, {
      method: methode,
      headers: { ...(corps === undefined ? {} : { "content-type": "application/json" }), "x-cb": "1", ...entetes },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
    return { code: r.status, corps: (await r.json().catch(() => null)) as any };
  };
  const deposer = async (chemin: string, contenu: Uint8Array, type = "application/octet-stream") => {
    const r = await fetch(url + chemin, { method: "POST", headers: { "content-type": type, "x-cb": "1" }, body: contenu });
    return { code: r.status, corps: (await r.json().catch(() => null)) as any };
  };
  const arreter = async () => {
    serveur.close();
    await base.fermer();
    await rm(dossierFichiers, { recursive: true, force: true });
  };
  return { url, base, dossierFichiers, appeler, deposer, arreter };
}

export const LANCEMENT = { client: "Maison Dupont", levier: "sma", produit: "Sérum éclat 30 ml", objectif: "Ventes en ligne" };

// Plus petit PNG valide (1 × 1 pixel).
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
