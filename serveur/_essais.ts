// Outils des tests d'API : une application sur un port libre, avec une base embarquée en mémoire.
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { creerApplication, type Acces } from "./application.ts";
import { creerBaseLocale } from "./base-locale.ts";
import { appliquerMigrations } from "./migrations.ts";

const DOSSIER_WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

export async function demarrerEssai(acces: Acces = "local") {
  const base = await creerBaseLocale();
  await appliquerMigrations(base);
  const serveur = http.createServer(creerApplication({ base, acces, dossierWeb: DOSSIER_WEB, utilisateurLocal: "poste-local" }));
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
  return { url, base, appeler, arreter: async () => { serveur.close(); await base.fermer(); } };
}
