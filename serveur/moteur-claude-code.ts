// Moteur de rédaction « Claude Code du poste » : appelle le Claude Code installé et connecté par la personne
// qui utilise l'application, en mode non interactif (claude -p), avec son propre abonnement.
// Règles (conditions d'Anthropic, relevées le 18/12/2026) : le programme Claude Code n'est pas modifié,
// l'application ne lit, ne stocke ni ne transmet aucun identifiant, et ce moteur ne sert que sur le poste
// de la personne, jamais derrière la connexion Google partagée du VPS.
import { spawn } from "node:child_process";
import { access, mkdir } from "node:fs/promises";
import { constants } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ErreurRedaction, type Demande, type Disponibilite, type Moteur } from "./redaction.ts";

const NOM = "claude-code";
const DELAI_MS = 240_000;
const TAILLE_MAX_SORTIE = 5 * 1024 * 1024;
const WINDOWS = process.platform === "win32";

async function existe(fichier: string) {
  try {
    await access(fichier, WINDOWS ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// Le programme « claude » : CB_CLAUDE s'il est donné, sinon le PATH. Sous Windows, une installation par npm
// ne met dans le PATH qu'un script claude.cmd, qu'on ne lance pas sans interpréteur : on prend le claude.exe qu'il appelle.
export async function trouverClaude(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  if (env.CB_CLAUDE) return (await existe(env.CB_CLAUDE)) ? env.CB_CLAUDE : null;
  const dossiers = (env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean);
  const candidats = dossiers.flatMap((d) =>
    WINDOWS ? [path.join(d, "claude.exe"), path.join(d, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe")] : [path.join(d, "claude")],
  );
  candidats.push(path.join(os.homedir(), ".local", "bin", WINDOWS ? "claude.exe" : "claude"));
  for (const c of candidats) if (await existe(c)) return c;
  return null;
}

// Environnement du programme : sans clé d'API ni fournisseur cloud, pour que l'appel passe par l'abonnement
// (une clé présente l'emporterait et serait facturée à l'usage).
export function environnement(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env = { ...source };
  for (const cle of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY", "CLAUDECODE"]) delete env[cle];
  return env;
}

type Resultat = { code: number | null; sortie: string; erreurs: string };

function executer(exe: string, args: string[], entree: string, cwd: string, delaiMs: number): Promise<Resultat> {
  return new Promise((ok, echec) => {
    const enfant = spawn(exe, args, { cwd, env: environnement(), windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let sortie = "";
    let erreurs = "";
    let fini = false;
    const minuteur = setTimeout(() => {
      if (fini) return;
      fini = true;
      enfant.kill();
      echec(new ErreurRedaction(`Claude n'a pas répondu en ${Math.round(delaiMs / 1000)} secondes. Réessayez.`));
    }, delaiMs);
    enfant.stdout.setEncoding("utf8").on("data", (d: string) => {
      sortie += d;
      if (sortie.length > TAILLE_MAX_SORTIE) enfant.kill();
    });
    enfant.stderr.setEncoding("utf8").on("data", (d: string) => {
      if (erreurs.length < 20_000) erreurs += d;
    });
    enfant.on("error", (e) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      echec(new ErreurRedaction(`Claude Code n'a pas pu être lancé (${e.message}).`));
    });
    enfant.on("close", (code) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      ok({ code, sortie, erreurs });
    });
    enfant.stdin.on("error", () => {});
    enfant.stdin.end(entree);
  });
}

// Message lisible pour le créateur, à partir de ce que Claude Code a renvoyé.
export function messageErreur(brut: string): string {
  if (/not logged in|\/login|invalid api key|authenticat|oauth token|unauthorized|401/i.test(brut))
    return "Claude Code n'est pas connecté sur ce poste. Ouvrez un terminal, lancez « claude », connectez-vous avec /login, puis réessayez.";
  if (/usage limit|rate.?limit|limit reached|limit will reset|weekly limit|5-hour/i.test(brut))
    return "La limite d'usage de votre abonnement Claude est atteinte. Réessayez plus tard : l'heure de reprise est indiquée dans Claude.";
  if (/overloaded|529/i.test(brut)) return "Claude est surchargé pour le moment. Réessayez dans quelques minutes.";
  const ligne = brut.trim().split(/\r?\n/).find(Boolean) ?? "réponse vide";
  return `Claude n'a pas pu rédiger : ${ligne.slice(0, 200)}`;
}

// Lit la sortie JSON de « claude -p --output-format json --json-schema ».
export function lireReponse({ code, sortie, erreurs }: Resultat): unknown {
  let j: any;
  try {
    j = JSON.parse(sortie);
  } catch {
    throw new ErreurRedaction(messageErreur(erreurs || sortie || `code de sortie ${code}`));
  }
  if (j?.is_error || (j?.subtype && j.subtype !== "success")) throw new ErreurRedaction(messageErreur(String(j?.result ?? j?.subtype ?? erreurs)));
  if (j?.structured_output !== undefined && j.structured_output !== null) return j.structured_output;
  try {
    return JSON.parse(String(j?.result ?? ""));
  } catch {
    throw new ErreurRedaction("La réponse de Claude est inutilisable (format inattendu). Réessayez.");
  }
}

export function creerMoteurClaudeCode(options: { modele?: string; delaiMs?: number } = {}): Moteur {
  const modele = options.modele ?? process.env.CB_MODELE_REDACTION ?? "opus";
  const delaiMs = options.delaiMs ?? DELAI_MS;
  // Dossier vide : Claude Code ne lit aucun CLAUDE.md ni réglage de projet.
  const dossier = path.join(os.tmpdir(), "creative-builds-redaction");
  let cache: { quand: number; valeur: Disponibilite } | null = null;

  async function disponible(): Promise<Disponibilite> {
    if (cache && Date.now() - cache.quand < 30_000) return cache.valeur;
    const valeur = await verifier();
    cache = { quand: Date.now(), valeur };
    return valeur;
  }

  async function verifier(): Promise<Disponibilite> {
    const exe = await trouverClaude();
    if (!exe)
      return { ok: false, moteur: NOM, message: "Claude Code n'est pas installé sur ce poste. Installez-le, connectez-vous avec votre compte Claude, puis rechargez la page." };
    try {
      await mkdir(dossier, { recursive: true });
      const r = await executer(exe, ["auth", "status"], "", dossier, 20_000);
      const etat = JSON.parse(r.sortie);
      if (!etat.loggedIn) return { ok: false, moteur: NOM, message: "Claude Code est installé mais pas connecté. Ouvrez un terminal, lancez « claude » et connectez-vous avec /login." };
      const abonnement = etat.authMethod === "claude.ai";
      return {
        ok: true,
        moteur: NOM,
        message: abonnement
          ? `Claude Code est connecté : la rédaction passe par votre abonnement Claude (modèle ${modele}).`
          : `Claude Code est connecté (méthode ${etat.authMethod ?? "inconnue"}) : la rédaction n'utilise pas un abonnement Claude.ai.`,
      };
    } catch {
      return { ok: false, moteur: NOM, message: "L'état de connexion de Claude Code n'a pas pu être lu. Lancez « claude » dans un terminal pour vérifier qu'il fonctionne." };
    }
  }

  async function demander(d: Demande): Promise<unknown> {
    const exe = await trouverClaude();
    if (!exe) throw new ErreurRedaction("Claude Code n'est pas installé sur ce poste.");
    await mkdir(dossier, { recursive: true });
    const args = [
      "-p",
      "--output-format", "json",
      "--json-schema", JSON.stringify(d.schema),
      "--model", d.modele ?? modele,
      "--tools", "",
      "--setting-sources", "",
      "--strict-mcp-config",
      "--no-session-persistence",
      "--max-turns", "5",
      "--system-prompt", d.systeme,
    ];
    // La consigne passe par l'entrée standard : la recommandation peut dépasser la longueur d'une ligne de commande.
    try {
      return lireReponse(await executer(exe, args, d.consigne, dossier, delaiMs));
    } catch (e) {
      // Après un échec (déconnexion, limite atteinte), l'état de Claude Code est relu à la prochaine demande.
      cache = null;
      throw e;
    }
  }

  return { nom: NOM, disponible, demander };
}
