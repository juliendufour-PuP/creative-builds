// Rendu des vidéos de motion design par HyperFrames (HeyGen, Apache 2.0), installé avec l'application
// (dépendance « hyperframes », version figée). Il demande FFmpeg sur le poste ; Chrome est téléchargé par
// HyperFrames au premier rendu. Le rendu tourne dans un processus séparé, un à la fois.
import { spawn } from "node:child_process";
import { access, readdir } from "node:fs/promises";
import { constants } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type DisponibiliteRendu = { ok: boolean; message: string; moteur: string };

export type Rendeur = {
  nom: string;
  disponible(): Promise<DisponibiliteRendu>;
  // Rend le projet (index.html et ses fichiers) dans la vidéo de sortie ; lève une ErreurRendu au message lisible.
  rendre(dossierProjet: string, sortie: string, surProgres?: (pourcent: number) => void): Promise<void>;
};

export class ErreurRendu extends Error {}

const NOM = "hyperframes";
const WINDOWS = process.platform === "win32";
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DELAI_MS = 6 * 60_000;

async function existe(fichier: string) {
  try {
    await access(fichier, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

// FFmpeg : CB_FFMPEG ou HYPERFRAMES_FFMPEG_PATH, sinon le PATH, sinon (Windows) le paquet winget Gyan.FFmpeg,
// que la session en cours ne voit pas encore dans le PATH juste après son installation.
export async function trouverFfmpeg(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  const donne = env.CB_FFMPEG ?? env.HYPERFRAMES_FFMPEG_PATH;
  if (donne) return (await existe(donne)) ? donne : null;
  const exe = WINDOWS ? "ffmpeg.exe" : "ffmpeg";
  for (const d of (env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean)) if (await existe(path.join(d, exe))) return path.join(d, exe);
  const autres = WINDOWS ? [] : ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"];
  for (const c of autres) if (await existe(c)) return c;
  if (WINDOWS && env.LOCALAPPDATA) {
    const paquets = path.join(env.LOCALAPPDATA, "Microsoft", "WinGet", "Packages");
    try {
      for (const p of (await readdir(paquets)).filter((n) => n.startsWith("Gyan.FFmpeg"))) {
        for (const v of await readdir(path.join(paquets, p))) {
          const c = path.join(paquets, p, v, "bin", "ffmpeg.exe");
          if (await existe(c)) return c;
        }
      }
    } catch {}
  }
  return null;
}

export const cheminCli = (env: NodeJS.ProcessEnv = process.env) => env.CB_HYPERFRAMES ?? path.join(RACINE, "node_modules", "hyperframes", "bin", "hyperframes.mjs");

// Le message d'erreur le plus parlant de la sortie de HyperFrames.
export function messageRendu(brut: string): string {
  if (/ffmpeg_not_found|ffmpeg.*(not found|required)/i.test(brut)) return "FFmpeg n'est pas installé sur ce poste : HyperFrames en a besoin pour encoder la vidéo.";
  if (/chrome_not_found|could not (find|install) .*chrom/i.test(brut)) return "HyperFrames n'a pas trouvé Chrome et n'a pas pu le télécharger. Vérifiez la connexion à internet, puis réessayez.";
  const lignes = brut.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("@hf-") && !/[█░]/.test(l));
  const erreur = [...lignes].reverse().find((l) => /error|erreur|failed|✗/i.test(l)) ?? lignes.at(-1) ?? "aucun message";
  return `Le rendu HyperFrames a échoué : ${erreur.slice(0, 220)}`;
}

export function creerRendeurHyperframes(options: { qualite?: string; delaiMs?: number } = {}): Rendeur {
  const qualite = options.qualite ?? process.env.CB_QUALITE_MOTION ?? "standard";
  const delaiMs = options.delaiMs ?? DELAI_MS;

  async function disponible(): Promise<DisponibiliteRendu> {
    if (!(await existe(cheminCli()))) return { ok: false, moteur: NOM, message: "HyperFrames n'est pas installé avec l'application. Lancez « npm install » dans le dossier de Creative Builds." };
    if (!(await trouverFfmpeg())) return { ok: false, moteur: NOM, message: "FFmpeg n'est pas installé sur ce poste. Sous Windows : « winget install --id Gyan.FFmpeg -e » ; sur Mac : « brew install ffmpeg ». Puis rechargez la page." };
    return { ok: true, moteur: NOM, message: "HyperFrames est prêt : les vidéos sont rendues sur ce poste, sans frais." };
  }

  async function rendre(dossierProjet: string, sortie: string, surProgres?: (pourcent: number) => void) {
    const ffmpeg = await trouverFfmpeg();
    if (!ffmpeg) throw new ErreurRendu("FFmpeg n'est pas installé sur ce poste : HyperFrames en a besoin pour encoder la vidéo.");
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      HYPERFRAMES_FFMPEG_PATH: ffmpeg,
      HYPERFRAMES_FFPROBE_PATH: path.join(path.dirname(ffmpeg), WINDOWS ? "ffprobe.exe" : "ffprobe"),
      // Ni statistiques d'usage envoyées à HeyGen, ni vérification de mise à jour, ni installation d'extras.
      HYPERFRAMES_NO_TELEMETRY: "1",
      DO_NOT_TRACK: "1",
      HYPERFRAMES_NO_UPDATE_CHECK: "1",
      HYPERFRAMES_NO_OPTIONAL_INSTALL: "1",
    };
    const args = [cheminCli(), "render", dossierProjet, "-o", sortie, "-q", qualite, "--workers", String(Math.max(1, Math.min(4, os.cpus().length - 1)))];
    await new Promise<void>((ok, echec) => {
      const enfant = spawn(process.execPath, args, { cwd: dossierProjet, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
      let journal = "";
      let fini = false;
      const garder = (d: string) => {
        journal = (journal + d).slice(-40_000);
        for (const m of d.matchAll(/@hf-progress (\{[^\n]*\})/g)) {
          try {
            const p = JSON.parse(m[1]);
            if (typeof p.pct === "number") surProgres?.(p.pct);
          } catch {}
        }
      };
      const minuteur = setTimeout(() => {
        if (fini) return;
        fini = true;
        enfant.kill();
        echec(new ErreurRendu(`Le rendu HyperFrames n'a pas abouti en ${Math.round(delaiMs / 60_000)} minutes.`));
      }, delaiMs);
      enfant.stdout.setEncoding("utf8").on("data", garder);
      enfant.stderr.setEncoding("utf8").on("data", garder);
      enfant.on("error", (e) => {
        if (fini) return;
        fini = true;
        clearTimeout(minuteur);
        echec(new ErreurRendu(`HyperFrames n'a pas pu être lancé (${e.message}).`));
      });
      enfant.on("close", async (code) => {
        if (fini) return;
        fini = true;
        clearTimeout(minuteur);
        if (code === 0 && (await existe(sortie))) ok();
        else echec(new ErreurRendu(messageRendu(journal)));
      });
    });
  }

  return { nom: NOM, disponible, rendre };
}
