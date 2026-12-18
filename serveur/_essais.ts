// Outils des tests d'API : une application sur un port libre, avec une base embarquée en mémoire,
// un dossier de fichiers temporaire et un faux lecteur de site.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { creerApplication, type Acces } from "./application.ts";
import { creerBaseLocale } from "./base-locale.ts";
import { appliquerMigrations } from "./migrations.ts";
import type { Lecteur } from "./lecture-site.ts";
import { creerRedacteur, ErreurRedaction, type Demande, type Moteur } from "./redaction.ts";
import { ErreurRendu, type Rendeur } from "./rendeur-hyperframes.ts";

const DOSSIER_WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

export async function demarrerEssai(acces: Acces = "local", lecteur?: Lecteur, moteur?: Moteur | null, rendeur?: Rendeur | null) {
  const base = await creerBaseLocale();
  await appliquerMigrations(base);
  const dossierFichiers = await mkdtemp(path.join(os.tmpdir(), "creative-builds-essai-"));
  const serveur = http.createServer(creerApplication({ base, acces, dossierWeb: DOSSIER_WEB, dossierFichiers, utilisateurLocal: "poste-local", lecteur, redacteur: moteur ? creerRedacteur(moteur) : null, rendeur }));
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

// Faux moteur de rédaction : réponses prévisibles, demandes gardées pour les vérifier.
export function fauxMoteur() {
  let compteur = 0;
  const etat = { ok: true, echec: null as string | null, demandes: [] as Demande[], hooksInterdits: [] as string[] };
  const concept = (n: number, prefixe = "Motivation") => ({
    motivation: `${prefixe} ${n}`,
    frein: `Frein ${n}`,
    benefice: `Bénéfice ${n}`,
    description: `Description ${n}`,
    hooks: [1, 2, 3].map((k) => etat.hooksInterdits[(n - 1) * 3 + k - 1] ?? `Hook ${n}.${k}`),
  });
  const moteur: Moteur = {
    nom: "faux",
    disponible: async () => ({ ok: etat.ok, moteur: "faux", message: etat.ok ? "Faux moteur prêt." : "Faux moteur coupé." }),
    async demander(d) {
      etat.demandes.push(d);
      if (etat.echec) throw new ErreurRedaction(etat.echec);
      compteur++;
      if (d.tache === "proposer") return { concepts: [1, 2, 3].map((n) => concept(n)) };
      // Concept redemandé avec une consigne : sa description la reprend (le scénario passe alors en UGC).
      if (d.tache === "concept") return { ...concept(compteur, "Nouvelle motivation"), ...(/consigne_du_createur/.test(d.consigne) ? { description: "Concept UGC, un influenceur parle du produit" } : {}) };
      if (d.tache === "motion")
        return {
          style: /UGC/.test(d.consigne) ? "ugc" : "affiche",
          scenes: [
            { texte: "Texte réécrit par Claude", animation: "zoom", fond: "photo" },
            { texte: `Frein en scène ${compteur}`, animation: "mot_a_mot", fond: "contraste" },
            { texte: "Le bénéfice en clair", animation: "inconnue", fond: "couleur" },
          ],
          appel: "Découvrir",
        };
      return { hook: `« Nouveau hook ${compteur} »` };
    },
  };
  return { moteur, etat };
}

// Faux rendu : écrit une vidéo factice, garde le HTML reçu, peut échouer sur demande.
export function fauxRendeur() {
  const etat = { ok: true, echecs: 0, html: [] as string[] };
  const rendeur: Rendeur = {
    nom: "faux-rendu",
    disponible: async () => ({ ok: etat.ok, moteur: "faux-rendu", message: etat.ok ? "Faux rendu prêt." : "FFmpeg n'est pas installé sur ce poste." }),
    async rendre(dossier, sortie, surProgres) {
      const { readFile } = await import("node:fs/promises");
      etat.html.push(await readFile(path.join(dossier, "index.html"), "utf8"));
      surProgres?.(50);
      if (etat.echecs > 0) {
        etat.echecs--;
        throw new ErreurRendu("Le rendu HyperFrames a échoué : essai");
      }
      await writeFile(sortie, Buffer.from("faux mp4 0123456789"));
    },
  };
  return { rendeur, etat };
}
