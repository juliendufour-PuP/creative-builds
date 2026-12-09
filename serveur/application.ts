// Application Creative Builds : pages de l'interface et API.
// Deux façons d'entrer :
//  - « google » : port identifié, joint seulement par le proxy de connexion Google (en-tête X-Forwarded-Email) ;
//  - « local » : port du poste ou du tunnel SSH, qui n'accorde aucune confiance aux en-têtes d'identité.
import type http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Requeteur } from "./base.ts";
import { CONTRAINTES, LEVIERS, NB_CONCEPTS, NB_HOOKS, NB_VIDEOS_DEFAUT } from "./leviers.ts";
import { calculerGrille } from "./grille.ts";
import * as lancements from "./lancements.ts";
import { ErreurMetier } from "./lancements.ts";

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

const TAILLE_MAX = 1024 * 1024;

async function lireCorps(requete: http.IncomingMessage): Promise<any> {
  if (!String(requete.headers["content-type"] ?? "").startsWith("application/json")) throw new ErreurMetier(415, "JSON attendu");
  const morceaux: Buffer[] = [];
  let taille = 0;
  for await (const m of requete) {
    taille += m.length;
    if (taille > TAILLE_MAX) throw new ErreurMetier(413, "Corps trop volumineux");
    morceaux.push(m);
  }
  try {
    const corps = JSON.parse(Buffer.concat(morceaux).toString("utf8") || "{}");
    if (!corps || typeof corps !== "object" || Array.isArray(corps)) throw new Error();
    return corps;
  } catch {
    throw new ErreurMetier(400, "JSON invalide");
  }
}

// Une écriture doit venir de l'interface elle-même : en-tête X-CB posé par le script, jamais depuis un autre site.
function ecriturePermise(requete: http.IncomingMessage) {
  return requete.headers["x-cb"] === "1" && requete.headers["sec-fetch-site"] !== "cross-site";
}

const reglages = () => ({
  leviers: Object.values(LEVIERS).map((l) => ({ id: l.id, nom: l.nom, placements: l.placements.map(({ id, nom, ratio }) => ({ id, nom, ratio })) })),
  contraintes: CONTRAINTES,
  concepts: NB_CONCEPTS,
  hooks: NB_HOOKS,
  nb_videos_defaut: NB_VIDEOS_DEFAUT,
});

async function traiterApi(requete: http.IncomingMessage, reponse: http.ServerResponse, chemin: string, params: URLSearchParams, identite: Identite, options: Options) {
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
    if (chemin === "/api/reglages" && methode === "GET") return repondre(200, reglages());
    if (chemin === "/api/grille" && methode === "GET") {
      const levier = LEVIERS[params.get("levier") ?? ""];
      const videos = Number(params.get("videos") ?? NB_VIDEOS_DEFAUT);
      if (!levier) return repondre(400, { erreur: "Levier inconnu" });
      try {
        return repondre(200, calculerGrille(levier, videos));
      } catch {
        return repondre(400, { erreur: "Nombre de vidéos hors limites" });
      }
    }

    if (methode !== "GET" && methode !== "HEAD" && !ecriturePermise(requete)) return repondre(403, { erreur: "Écriture refusée" });

    if (chemin === "/api/lancements") {
      if (methode === "GET") return repondre(200, { lancements: await lancements.lister(options.base) });
      if (methode === "POST") return repondre(201, { lancement: await lancements.creer(options.base, identite.email, await lireCorps(requete)) });
      return repondre(405, { erreur: "Méthode non permise" });
    }
    const un = /^\/api\/lancements\/([^/]+)$/.exec(chemin);
    if (un) {
      if (methode === "GET") return repondre(200, { lancement: await lancements.lire(options.base, un[1]) });
      if (methode === "PATCH") return repondre(200, { lancement: await lancements.modifier(options.base, un[1], await lireCorps(requete)) });
      return repondre(405, { erreur: "Méthode non permise" });
    }
    return repondre(404, { erreur: "Route inconnue" });
  } catch (e: any) {
    if (e instanceof ErreurMetier) return repondre(e.code, { erreur: e.message, ...(e.champs ? { champs: e.champs } : {}) });
    // Violations de contraintes SQL : message générique, détail dans les journaux du serveur.
    if (typeof e?.code === "string" && /^(22|23)/.test(e.code)) {
      console.error("Données refusées :", e.message);
      return repondre(400, { erreur: "Données refusées par la base" });
    }
    console.error("Erreur API :", e);
    return repondre(500, { erreur: "Erreur interne" });
  }
}

export function creerApplication(options: Options): http.RequestListener {
  const dossierWeb = path.resolve(options.dossierWeb);
  return (requete, reponse) => {
    const { pathname: chemin, searchParams: params } = new URL(requete.url ?? "/", "http://creative-builds");
    const identite = identifier(requete, options);
    // Sans identité, rien ne répond : ni page, ni fichier, ni API.
    if (!identite) {
      reponse.writeHead(401, { ...ENTETES, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }).end("Connexion requise");
      return;
    }
    if (chemin.startsWith("/api/")) {
      traiterApi(requete, reponse, chemin, params, identite, options).catch(() => reponse.destroy());
      return;
    }
    if (requete.method !== "GET" && requete.method !== "HEAD") {
      reponse.writeHead(405, { ...ENTETES, Allow: "GET, HEAD" }).end();
      return;
    }
    servirFichier(dossierWeb, chemin, reponse).catch(() => reponse.destroy());
  };
}
