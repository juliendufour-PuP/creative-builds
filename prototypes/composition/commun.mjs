// JETABLE (ticket 09) : ce qui est commun aux deux pistes du prototype de composition.
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, existsSync, readFileSync } from "node:fs";

export const ICI = new URL(".", import.meta.url).pathname;
export const ENTREES = ICI + "entrees/";
export const SORTIES = ICI + "sorties/";

// Zones à laisser libres, en part de la hauteur ou de la largeur.
// Stories et Reels : 14 % en haut, 35 % en bas, 6 % sur les côtés (fiches Ads Guide de Meta, lues le 09/12/2026).
// Fil 4:5 : Meta ne donne aucun chiffre, seulement « bords inférieurs et latéraux libres » ; 6 % est notre choix.
export const PLACEMENTS = {
  fil: { l: 1080, h: 1350, zone: { haut: 0.06, bas: 0.06, cotes: 0.06 } },
  story: { l: 1080, h: 1920, zone: { haut: 0.14, bas: 0.35, cotes: 0.06 } },
  reel: { l: 1080, h: 1920, zone: { haut: 0.14, bas: 0.35, cotes: 0.06 } },
};

export const HOOK = "Votre peau mérite mieux qu'un sérum de plus.";
export const FORET = "#203b32";
export const IPS = 30;
export const DUREE = 5;

export const POLICE = readFileSync("/System/Library/Fonts/Supplemental/Arial Bold.ttf");
const uri = (type, octets) => `data:${type};base64,${Buffer.from(octets).toString("base64")}`;
export const LOGO = uri(
  "image/svg+xml",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="58" fill="#e8fe8a"/><path d="M60 24c20 14 28 34 0 72c-28-38-20-58 0-72z" fill="#203b32"/></svg>`,
);

// État de l'animation à l'instant t : le hook entre en 0,6 s, puis le logo de fin couvre l'image sur les 1,2 dernières secondes.
export function animation(t) {
  const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const entree = lisse((t - 0.3) / 0.6);
  const fin = lisse((t - (DUREE - 1.2)) / 0.4);
  return { hook: +(entree * (1 - fin)).toFixed(3), dy: Math.round((1 - entree) * 60), fin: +fin.toFixed(3) };
}

// Image et vidéo d'exemple, fabriquées par ffmpeg : aucune génération payante.
export function preparerExemples() {
  mkdirSync(ENTREES, { recursive: true });
  mkdirSync(SORTIES, { recursive: true });
  const source = "gradients=s=1080x1920:c0=0x7a4b2a:c1=0xd9a05b:c2=0x2f5d50:c3=0xf2d8b0:n=4:speed=0.02";
  if (!existsSync(ENTREES + "video.mp4")) {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `${source}:r=${IPS}:d=${DUREE}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", ENTREES + "video.mp4"]);
  }
  if (!existsSync(ENTREES + "image.jpg")) {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "2", "-i", ENTREES + "video.mp4", "-frames:v", "1", "-q:v", "2", ENTREES + "image.jpg"]);
  }
  return { image: uri("image/jpeg", readFileSync(ENTREES + "image.jpg")), video: ENTREES + "video.mp4" };
}

// Pose une suite d'images transparentes (une par image de la vidéo) sur la vidéo.
export async function composerVideo(video, images, sortie) {
  const ffmpeg = spawn(
    "ffmpeg",
    ["-v", "error", "-y", "-i", video, "-f", "image2pipe", "-framerate", String(IPS), "-c:v", "png", "-i", "-", "-filter_complex", "[0:v][1:v]overlay=shortest=1", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", sortie],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const fini = new Promise((ok, ko) => ffmpeg.on("close", (code) => (code === 0 ? ok() : ko(new Error(`ffmpeg ${code}`)))));
  for await (const image of images) {
    if (!ffmpeg.stdin.write(image)) await new Promise((ok) => ffmpeg.stdin.once("drain", ok));
  }
  ffmpeg.stdin.end();
  await fini;
}

// Mémoire résidente du processus et de tous ses descendants (Chromium, ffmpeg), relevée 5 fois par seconde.
export function suivreMemoire() {
  let pic = 0;
  const relever = () => {
    const lignes = execFileSync("ps", ["-axo", "pid=,ppid=,rss="]).toString().trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
    const famille = new Set([process.pid]);
    for (let ajout = true; ajout; ) {
      ajout = false;
      for (const [pid, ppid] of lignes) if (famille.has(ppid) && !famille.has(pid)) (famille.add(pid), (ajout = true));
    }
    const total = lignes.filter(([pid]) => famille.has(pid)).reduce((s, [, , rss]) => s + rss, 0);
    pic = Math.max(pic, total);
  };
  const minuterie = setInterval(relever, 200);
  return () => (clearInterval(minuterie), relever(), Math.round(pic / 1024));
}

export async function chronometrer(nom, travail) {
  const debut = performance.now();
  const resultat = await travail();
  console.log(`${nom.padEnd(34)} ${((performance.now() - debut) / 1000).toFixed(2)} s`);
  return resultat;
}
