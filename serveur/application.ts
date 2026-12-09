// Application Creative Builds : pages de l'interface et API.
// Deux façons d'entrer :
//  - « google » : port identifié, joint seulement par le proxy de connexion Google (en-tête X-Forwarded-Email) ;
//  - « local » : port du poste ou du tunnel SSH, qui n'accorde aucune confiance aux en-têtes d'identité.
import type http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Requeteur } from "./base.ts";

export type Acces = "google" | "local";

export type Options = {
  base: Requeteur;
  acces: Acces;
  dossierWeb: string;
  utilisateurLocal?: string;
};

export type Identite = { email: string; acces: Acces };

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".ico": "image/x-icon",
};

export const ENTETES = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

const ADRESSE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/;

function identifier(requete: http.IncomingMessage, options: Options): Identite | null {
  if (options.acces === "local") return { email: options.utilisateurLocal ?? "local", acces: "local" };
  const entete = requete.headers["x-forwarded-email"];
  const email = (Array.isArray(entete) ? entete[0] : entete ?? "").trim().toLowerCase();
  return ADRESSE.test(email) ? { email, acces: "google" } : null;
}

async function servirFichier(dossierWeb: string, chemin: string, reponse: http.ServerResponse) {
  const introuvable = () => reponse.writeHead(404, ENTETES).end("Introuvable");
  let relatif: string;
  try {
    relatif = chemin === "/" ? "index.html" : decodeURIComponent(chemin.slice(1));
  } catch {
    return introuvable();
  }
  const complet = path.resolve(dossierWeb, relatif);
  const type = TYPES[path.extname(complet)];
  if (!type || !complet.startsWith(dossierWeb + path.sep) || relatif.split(/[\\/]/).some((p) => p.startsWith("_") || p.startsWith("."))) return introuvable();
  try {
    const contenu = await readFile(complet);
    reponse.writeHead(200, { ...ENTETES, "Content-Type": type, "Cache-Control": "no-cache" }).end(contenu);
  } catch {
    introuvable();
  }
}

async function traiterApi(requete: http.IncomingMessage, reponse: http.ServerResponse, chemin: string, identite: Identite, options: Options) {
  const repondre = (code: number, corps: unknown) =>
    reponse.writeHead(code, { ...ENTETES, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(JSON.stringify(corps));
  const methode = requete.method ?? "GET";
  try {
    if (chemin === "/api/sante" && methode === "GET") {
      let base = false;
      try {
        await options.base.query("SELECT 1 FROM creative.schema_migrations LIMIT 1");
        base = true;
      } catch {}
      return repondre(base ? 200 : 503, { ok: base, base });
    }
    if (chemin === "/api/moi" && methode === "GET") return repondre(200, identite);
    return repondre(404, { erreur: "Route inconnue" });
  } catch (e) {
    console.error("Erreur API :", e);
    return repondre(500, { erreur: "Erreur interne" });
  }
}

export function creerApplication(options: Options): http.RequestListener {
  const dossierWeb = path.resolve(options.dossierWeb);
  return (requete, reponse) => {
    const chemin = new URL(requete.url ?? "/", "http://creative-builds").pathname;
    const identite = identifier(requete, options);
    // Sans identité, rien ne répond : ni page, ni fichier, ni API.
    if (!identite) {
      reponse.writeHead(401, { ...ENTETES, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }).end("Connexion requise");
      return;
    }
    if (chemin.startsWith("/api/")) {
      traiterApi(requete, reponse, chemin, identite, options).catch(() => reponse.destroy());
      return;
    }
    if (requete.method !== "GET" && requete.method !== "HEAD") {
      reponse.writeHead(405, { ...ENTETES, Allow: "GET, HEAD" }).end();
      return;
    }
    servirFichier(dossierWeb, chemin, reponse).catch(() => reponse.destroy());
  };
}
