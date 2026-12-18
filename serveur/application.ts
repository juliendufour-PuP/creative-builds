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
import { ErreurMetier } from "./erreurs.ts";
import * as lancements from "./lancements.ts";
import * as budget from "./budget.ts";
import * as pieces from "./pieces.ts";
import { composerResume, ErreurLecture, lireSite, type Lecteur } from "./lecture-site.ts";
import * as concepts from "./concepts.ts";
import * as echange from "./echange.ts";
import * as referentiel from "./referentiel.ts";
import type { Redacteur } from "./redaction.ts";
import * as motion from "./motion.ts";
import * as notes from "./notes.ts";
import type { Rendeur } from "./rendeur-hyperframes.ts";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";

export type Acces = "google" | "local";

export type Options = {
  base: Requeteur;
  acces: Acces;
  dossierWeb: string;
  // Dossier des fichiers déposés et produits, rangés par lancement.
  dossierFichiers: string;
  utilisateurLocal?: string;
  // Domaine des adresses admises par la connexion Google (par exemple « pumpup.fr »). Absent : toute adresse transmise par le proxy.
  domaineAdresses?: string;
  // Lecture du site du client : remplacée par un faux dans les tests.
  lecteur?: Lecteur;
  // Rédaction des concepts et des hooks. Absente sur l'accès « google » : l'abonnement Claude d'une personne
  // ne sert jamais aux autres utilisateurs du serveur.
  redacteur?: Redacteur | null;
  // Rendu des vidéos de motion design (HyperFrames), sur le poste seulement, comme la rédaction.
  rendeur?: Rendeur | null;
  // Modèle Claude des scénarios de motion design.
  modeleMotion?: string;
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

// Un fichier déposé n'exécute rien, même ouvert seul dans un onglet (un SVG peut contenir du script).
const ENTETES_FICHIER = { ...ENTETES, "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" };

const ADRESSE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/;
const TAILLE_MAX_JSON = 1024 * 1024;

function identifier(requete: http.IncomingMessage, options: Options): Identite | null {
  if (options.acces === "local") return { email: options.utilisateurLocal ?? "local", acces: "local" };
  const entete = requete.headers["x-forwarded-email"];
  const email = (Array.isArray(entete) ? entete[0] : entete ?? "").trim().toLowerCase();
  if (!ADRESSE.test(email)) return null;
  if (options.domaineAdresses && !email.endsWith(`@${options.domaineAdresses.toLowerCase()}`)) return null;
  return { email, acces: "google" };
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

async function servirPiece(options: Options, id: string, reponse: http.ServerResponse) {
  try {
    const f = await pieces.fichier(options.base, options.dossierFichiers, id);
    const contenu = await readFile(f.chemin);
    reponse
      .writeHead(200, {
        ...ENTETES_FICHIER,
        "Content-Type": f.mime,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(f.nom)}`,
        "Cache-Control": "private, max-age=300",
      })
      .end(contenu);
  } catch {
    reponse.writeHead(404, ENTETES).end("Introuvable");
  }
}

// Vidéo produite, avec les plages d'octets demandées par le lecteur vidéo du navigateur.
// nomTelechargement : la vidéo est proposée en téléchargement sous ce nom, au lieu d'être lue dans la page.
async function servirVideo(requete: http.IncomingMessage, reponse: http.ServerResponse, chemin: string, nomTelechargement?: string) {
  const { size } = await stat(chemin);
  const entetes: Record<string, string> = { ...ENTETES_FICHIER, "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=300" };
  if (nomTelechargement) entetes["Content-Disposition"] = `attachment; filename="video.mp4"; filename*=UTF-8''${encodeURIComponent(nomTelechargement)}`;
  const plage = /^bytes=(\d*)-(\d*)$/.exec(String(requete.headers.range ?? ""));
  if (plage && (plage[1] || plage[2])) {
    const debut = plage[1] ? Number(plage[1]) : Math.max(0, size - Number(plage[2]));
    const fin = plage[1] && plage[2] ? Math.min(Number(plage[2]), size - 1) : size - 1;
    if (debut >= size || debut > fin) return reponse.writeHead(416, { ...ENTETES, "Content-Range": `bytes */${size}` }).end();
    reponse.writeHead(206, { ...entetes, "Content-Range": `bytes ${debut}-${fin}/${size}`, "Content-Length": fin - debut + 1 });
    return createReadStream(chemin, { start: debut, end: fin }).pipe(reponse);
  }
  reponse.writeHead(200, { ...entetes, "Content-Length": size });
  createReadStream(chemin).pipe(reponse);
}

async function lireOctets(requete: http.IncomingMessage, max: number, messageTrop: string): Promise<Buffer> {
  const morceaux: Buffer[] = [];
  let taille = 0;
  for await (const m of requete) {
    taille += m.length;
    if (taille > max) throw new ErreurMetier(413, messageTrop);
    morceaux.push(m);
  }
  return Buffer.concat(morceaux);
}

const estJson = (requete: http.IncomingMessage) => String(requete.headers["content-type"] ?? "").startsWith("application/json");

// Texte d'une requête : UTF-8, ou à défaut Windows-1252 (PowerShell 5.1 et d'anciens outils l'envoient ainsi).
// Décoder ce texte en UTF-8 transformerait chaque lettre accentuée en « � », sans retour possible.
export function decoderTexte(octets: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}

async function lireCorps(requete: http.IncomingMessage, max = TAILLE_MAX_JSON): Promise<any> {
  if (!estJson(requete)) throw new ErreurMetier(415, "JSON attendu");
  const octets = await lireOctets(requete, max, max === TAILLE_MAX_JSON ? "Corps trop volumineux" : "Ce fichier est trop volumineux pour être importé.");
  try {
    const corps = JSON.parse(decoderTexte(octets) || "{}");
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
  plafond_defaut: budget.PLAFOND_DEFAUT,
  tarifs: budget.TARIFS,
  nb_references: budget.NB_REFERENCES,
  pieces: Object.entries(pieces.TYPES_PIECES).map(([type, r]) => ({ type, ...r })),
  formats_acceptes: pieces.FORMATS_ACCEPTES,
  taille_max_fichier: pieces.TAILLE_MAX_FICHIER,
});

// Lit le site du client et enregistre le résumé de marque et la palette proposés.
// Si une charte est fournie, c'est elle qui prime : la palette déjà saisie n'est pas remplacée.
async function lireLeSite(options: Options, id: string) {
  const lancement = await lancements.lire(options.base, id);
  const liste = await pieces.lister(options.base, id);
  const site = liste.find((p) => p.type === "site");
  if (!site) throw new ErreurMetier(400, "Ajoutez d'abord l'adresse du site du client.");
  const charte = liste.some((p) => p.type === "charte");
  const actuelle = lancement.marque ?? {};
  const lu_le = new Date().toISOString();
  try {
    const lecture = await (options.lecteur ?? lireSite)(site.url);
    const marque = {
      resume: composerResume(lecture),
      palette: charte && actuelle.palette?.length ? actuelle.palette : lecture.couleurs,
      palette_site: lecture.couleurs,
      images: lecture.images,
      source: "site",
      charte,
      lu_le,
    };
    return { lu: true, lancement: await lancements.enregistrerMarque(options.base, id, marque) };
  } catch (e) {
    if (!(e instanceof ErreurLecture)) console.error("Lecture du site :", e);
    const message = e instanceof ErreurLecture ? e.message : "Le site n'a pas pu être lu.";
    const marque = { resume: actuelle.resume ?? "", palette: actuelle.palette ?? [], ...actuelle, erreur: message, lu_le };
    return { lu: false, message: `${message} Saisissez le résumé et la palette à la main.`, lancement: await lancements.enregistrerMarque(options.base, id, marque) };
  }
}

async function traiterApi(requete: http.IncomingMessage, reponse: http.ServerResponse, chemin: string, params: URLSearchParams, identite: Identite, options: Options) {
  const repondre = (code: number, corps: unknown) =>
    reponse.writeHead(code, { ...ENTETES, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(JSON.stringify(corps));
  const methode = requete.method ?? "GET";
  const { base, dossierFichiers } = options;
  const moyens: motion.Moyens = { redacteur: options.redacteur, rendeur: options.rendeur, dossierFichiers, modele: options.modeleMotion };
  try {
    if (chemin === "/api/sante" && methode === "GET") {
      let ok = false;
      try {
        await base.query("SELECT 1 FROM creative.schema_migrations LIMIT 1");
        ok = true;
      } catch {}
      return repondre(ok ? 200 : 503, { ok, base: ok });
    }
    if (chemin === "/api/moi" && methode === "GET") return repondre(200, identite);
    if (chemin === "/api/reglages" && methode === "GET") return repondre(200, reglages());
    if (chemin === "/api/redaction" && methode === "GET") {
      if (!options.redacteur) {
        return repondre(200, { ok: false, moteur: null, message: "La rédaction par Claude n'est pas disponible ici. Ouvrez Creative Builds sur votre poste, avec Claude Code installé et connecté." });
      }
      return repondre(200, await options.redacteur.disponible());
    }
    if (chemin === "/api/motion" && methode === "GET") return repondre(200, await motion.disponibilite(moyens));
    if (chemin === "/api/grille" && methode === "GET") {
      const levier = LEVIERS[params.get("levier") ?? ""];
      const videos = Number(params.get("videos") ?? NB_VIDEOS_DEFAUT);
      if (!levier) return repondre(400, { erreur: "Levier inconnu" });
      try {
        const grille = calculerGrille(levier, videos);
        return repondre(200, { ...grille, estimations: budget.estimer(grille) });
      } catch {
        return repondre(400, { erreur: "Nombre de vidéos hors limites" });
      }
    }

    if (methode !== "GET" && methode !== "HEAD" && !ecriturePermise(requete)) return repondre(403, { erreur: "Écriture refusée" });

    if (chemin === "/api/lancements") {
      if (methode === "GET") return repondre(200, { lancements: await lancements.lister(base) });
      if (methode === "POST") return repondre(201, { lancement: await lancements.creer(base, identite.email, await lireCorps(requete)) });
      return repondre(405, { erreur: "Méthode non permise" });
    }

    if (chemin === "/api/referentiel") {
      if (methode === "GET") return repondre(200, await referentiel.lire(base));
      if (methode === "POST") return repondre(200, await referentiel.importer(base, identite.email, await lireCorps(requete, referentiel.TAILLE_MAX_IMPORT)));
      return repondre(405, { erreur: "Méthode non permise" });
    }

    if (chemin === "/api/lancements/import") {
      if (methode !== "POST") return repondre(405, { erreur: "Méthode non permise" });
      const donnees = await lireCorps(requete, echange.TAILLE_MAX_IMPORT);
      return repondre(201, { lancement: await echange.importer(base, dossierFichiers, identite.email, donnees) });
    }

    const piece = /^\/api\/pieces\/([^/]+)$/.exec(chemin);
    if (piece) {
      if (methode !== "DELETE") return repondre(405, { erreur: "Méthode non permise" });
      await pieces.supprimer(base, dossierFichiers, piece[1]);
      return repondre(200, { ok: true });
    }

    // Concepts et hooks : /concepts, /concepts/2, /concepts/2/redemander, /concepts/2/hooks/3, /concepts/2/hooks/3/redemander.
    const redaction = /^\/api\/lancements\/([^/]+)\/concepts(?:\/(\d+)(?:\/hooks\/(\d+))?(\/redemander)?)?$/.exec(chemin);
    if (redaction) {
      const [, id, c, k, redemander] = redaction;
      const { redacteur } = options;
      if (!c) {
        if (redemander) return repondre(404, { erreur: "Route inconnue" });
        if (methode === "GET") return repondre(200, await concepts.lister(base, id));
        if (methode === "POST") return repondre(200, await concepts.proposer(base, redacteur, id));
        if (methode === "DELETE") return repondre(200, { lancement: await concepts.abandonner(base, id) });
        return repondre(405, { erreur: "Méthode non permise" });
      }
      if (redemander) {
        if (methode !== "POST") return repondre(405, { erreur: "Méthode non permise" });
        if (k) return repondre(200, await concepts.redemanderHook(base, redacteur, id, c, k));
        // Consigne facultative du créateur (« un concept UGC avec un influenceur »).
        const corps = estJson(requete) ? await lireCorps(requete) : {};
        return repondre(200, await concepts.redemanderConcept(base, redacteur, id, c, corps.consigne));
      }
      if (methode !== "PATCH") return repondre(405, { erreur: "Méthode non permise" });
      const corps = await lireCorps(requete);
      return repondre(200, k ? await concepts.modifierHook(base, id, c, k, corps) : await concepts.modifierConcept(base, id, c, corps));
    }

    // Vidéos de motion design : /motions, /motions/2/3 (nouvelle version), /motions/2/3/video.
    const motions = /^\/api\/lancements\/([^/]+)\/motions(?:\/(\d+)\/(\d+)(\/video)?)?$/.exec(chemin);
    if (motions) {
      const [, id, c, k, video] = motions;
      if (video) {
        if (methode === "POST") {
          const contenu = await lireOctets(requete, motion.TAILLE_MAX_VIDEO, "Cette vidéo dépasse 200 Mo.");
          return repondre(200, await motion.deposer(base, dossierFichiers, id, c, k, contenu, params.get("nom") ?? ""));
        }
        if (methode !== "GET") return repondre(405, { erreur: "Méthode non permise" });
        const fichier = await motion.fichierVideo(base, dossierFichiers, id, c, k);
        let nom: string | undefined;
        if (params.get("telecharger")) {
          const l = await lancements.lire(base, id);
          nom = `${l.client} - concept ${c} - hook ${k}.mp4`.replace(/[\u0000-\u001f\\/:*?"<>|]/g, " ");
        }
        return await servirVideo(requete, reponse, fichier, nom);
      }
      if (c) {
        if (methode !== "POST") return repondre(405, { erreur: "Méthode non permise" });
        return repondre(200, await motion.regenerer(base, moyens, id, c, k, await lireCorps(requete)));
      }
      if (methode === "GET") return repondre(200, await motion.lister(base, id));
      if (methode === "POST") return repondre(200, await motion.lancer(base, moyens, id));
      return repondre(405, { erreur: "Méthode non permise" });
    }

    // Toutes les vidéos créées (versions) : /videos, /videos/<id> (le fichier).
    const routeVideos = /^\/api\/lancements\/([^/]+)\/videos(?:\/([^/]+))?$/.exec(chemin);
    if (routeVideos) {
      const [, id, vid] = routeVideos;
      if (methode !== "GET") return repondre(405, { erreur: "Méthode non permise" });
      if (!vid) return repondre(200, { videos: await motion.listerVersions(base, id) });
      const { chemin: fichier, concept, hook } = await motion.fichierVersion(base, dossierFichiers, id, vid);
      let nom: string | undefined;
      if (params.get("telecharger")) {
        const l = await lancements.lire(base, id);
        nom = `${l.client} - concept ${concept} - hook ${hook}.mp4`.replace(/[\u0000-\u001f\\/:*?"<>|]/g, " ");
      }
      return await servirVideo(requete, reponse, fichier, nom);
    }

    // Notes du tableau blanc : /notes, /notes/<id>.
    const routeNotes = /^\/api\/lancements\/([^/]+)\/notes(?:\/([^/]+))?$/.exec(chemin);
    if (routeNotes) {
      const [, id, noteId] = routeNotes;
      if (!noteId) {
        if (methode === "GET") return repondre(200, { notes: await notes.lister(base, id) });
        if (methode === "POST") return repondre(201, { note: await notes.creer(base, id, identite.email, await lireCorps(requete)) });
        return repondre(405, { erreur: "Méthode non permise" });
      }
      if (methode === "PATCH") return repondre(200, { note: await notes.modifier(base, id, noteId, await lireCorps(requete)) });
      if (methode === "DELETE") {
        await notes.supprimer(base, id, noteId);
        return repondre(200, { ok: true });
      }
      return repondre(405, { erreur: "Méthode non permise" });
    }

    const route = /^\/api\/lancements\/([^/]+)(?:\/([a-z]+))?$/.exec(chemin);
    if (route) {
      const [, id, suite] = route;
      if (!suite) {
        if (methode === "GET") return repondre(200, { lancement: await lancements.lire(base, id) });
        if (methode === "PATCH") return repondre(200, { lancement: await lancements.modifier(base, id, await lireCorps(requete)) });
        return repondre(405, { erreur: "Méthode non permise" });
      }
      if (suite === "export" && methode === "GET") {
        const contenu = await echange.exporter(base, dossierFichiers, id);
        const date = new Date().toISOString().slice(0, 10);
        const nom = `Lancement - ${contenu.lancement.client} - ${date}.json`.replace(/[\u0000-\u001f\\/:*?"<>|]/g, " ");
        return reponse
          .writeHead(200, {
            ...ENTETES,
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="lancement.json"; filename*=UTF-8''${encodeURIComponent(nom)}`,
            "Cache-Control": "no-store",
          })
          .end(JSON.stringify(contenu));
      }
      if (suite === "budget" && methode === "GET") {
        const lancement = await lancements.lire(base, id);
        return repondre(200, { ...(await budget.etatBudget(base, id)), estimations: lancement.estimations, accords: await budget.accords(base, id) });
      }
      if (suite === "accord" && methode === "POST") return repondre(200, await budget.accorder(base, id, identite.email, await lireCorps(requete)));
      if (suite === "pieces" && methode === "GET") return repondre(200, { pieces: await pieces.lister(base, id), manque: await pieces.manque(base, id) });
      if (suite === "pieces" && methode === "POST") {
        const ajoutee = estJson(requete)
          ? await pieces.ajouterLien(base, dossierFichiers, id, identite.email, await lireCorps(requete))
          : await pieces.ajouterFichier(base, dossierFichiers, id, identite.email, {
              type: params.get("type"),
              nom: params.get("nom") ?? "",
              contenu: await lireOctets(requete, pieces.TAILLE_MAX_FICHIER, "Ce fichier dépasse 20 Mo."),
            });
        return repondre(201, { piece: ajoutee, manque: await pieces.manque(base, id) });
      }
      if (suite === "lecture" && methode === "POST") return repondre(200, await lireLeSite(options, id));
      if (suite === "validation" && methode === "POST") return repondre(200, { lancement: await concepts.valider(base, id) });
      if (suite === "reouverture" && methode === "POST") return repondre(200, { lancement: await concepts.rouvrir(base, id) });
      if (suite === "references" && methode === "POST") return repondre(200, await concepts.ouvrirReferences(base, id));
      return repondre(404, { erreur: "Route inconnue" });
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
    const fichier = /^\/fichiers\/([^/]+)$/.exec(chemin);
    if (fichier) {
      servirPiece(options, fichier[1], reponse).catch(() => reponse.destroy());
      return;
    }
    servirFichier(dossierWeb, chemin, reponse).catch(() => reponse.destroy());
  };
}
