// Lecture du site du client : textes principaux, images et couleurs, pour proposer un résumé de marque et une palette.
// La lecture réelle passe par l'interface Lecteur, remplacée par un faux dans les tests.
import { lookup } from "node:dns/promises";
import net from "node:net";

export type Lecture = { adresse: string; titre: string; description: string; titres: string[]; couleurs: string[]; images: string[] };
export type Lecteur = (adresse: string) => Promise<Lecture>;

export class ErreurLecture extends Error {}

const TAILLE_MAX = 1.5 * 1024 * 1024;
const DELAI = 8000;
const MAX_REDIRECTIONS = 4;
const MAX_FEUILLES = 4;

// --- Extraction (pure) ---

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", rsquo: "’", laquo: "«", raquo: "»" };
const decoder = (t: string) =>
  t
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (tout, nom) => ENTITES[nom.toLowerCase()] ?? tout);
const nettoyer = (t: string) => decoder(t.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

function meta(html: string, nom: string) {
  const balises = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const b of balises) {
    if (!new RegExp(`\\b(?:name|property)\\s*=\\s*["']${nom}["']`, "i").test(b)) continue;
    const contenu = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(b);
    if (contenu) return nettoyer(contenu[1] ?? contenu[2] ?? "");
  }
  return "";
}

function absolue(lien: string, base: string) {
  try {
    const u = new URL(decoder(lien), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function normaliser(hex: string) {
  const h = hex.toLowerCase();
  return h.length === 3 ? `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}` : `#${h}`;
}

// Les gris, le blanc et le noir ne disent rien d'une marque : on les écarte.
function neutre(couleur: string) {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16));
  return Math.max(r, v, b) - Math.min(r, v, b) < 28;
}

export function extraireCouleurs(sources: string[], prioritaires: string[] = [], max = 6): string[] {
  const compte = new Map<string, number>();
  for (const brute of sources) {
    // Les couleurs par défaut de WordPress sont dans toutes ses pages : elles ne sont pas celles de la marque.
    const source = brute.replace(/--wp--preset--[a-z0-9-]+\s*:[^;}]*/gi, "");
    for (const m of source.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])/gi)) {
      const c = normaliser(m[1]);
      if (!neutre(c)) compte.set(c, (compte.get(c) ?? 0) + 1);
    }
  }
  for (const p of prioritaires) {
    const m = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(p.trim());
    if (m && !neutre(normaliser(m[1]))) compte.set(normaliser(m[1]), (compte.get(normaliser(m[1])) ?? 0) + 1000);
  }
  return [...compte.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([c]) => c);
}

export function feuillesDeStyle(html: string, adresse: string): string[] {
  const liens: string[] = [];
  for (const b of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel\s*=\s*["']?[^"'>]*stylesheet/i.test(b)) continue;
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(b);
    const url = href && absolue(href[1] ?? href[2] ?? href[3], adresse);
    if (url && !liens.includes(url)) liens.push(url);
  }
  return liens.slice(0, MAX_FEUILLES);
}

export function extraire(html: string, feuilles: string[], adresse: string): Lecture {
  const sansScripts = html.replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ");
  const titre = nettoyer(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(sansScripts)?.[1] ?? "") || meta(html, "og:title");
  const description = meta(html, "description") || meta(html, "og:description");
  const titres: string[] = [];
  for (const m of sansScripts.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const t = nettoyer(m[2]);
    if (t && t.length <= 200 && !titres.includes(t)) titres.push(t);
    if (titres.length >= 12) break;
  }
  const images: string[] = [];
  const ajouter = (lien: string | null) => {
    if (lien && !images.includes(lien) && images.length < 8) images.push(lien);
  };
  const og = meta(html, "og:image");
  if (og) ajouter(absolue(og, adresse));
  for (const m of sansScripts.matchAll(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const src = m[1] ?? m[2] ?? "";
    if (!src.startsWith("data:")) ajouter(absolue(src, adresse));
  }
  const styles = [...sansScripts.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
  const enLigne = [...sansScripts.matchAll(/\bstyle\s*=\s*"([^"]*)"/gi)].map((m) => m[1]);
  const couleurs = extraireCouleurs([...styles, ...enLigne, ...feuilles], [meta(html, "theme-color"), meta(html, "msapplication-TileColor")]);
  return { adresse, titre, description, titres, couleurs, images };
}

// Résumé de départ, à partir de ce que le site dit de lui-même. Le créateur le corrige ensuite.
export function composerResume(l: Lecture): string {
  const lignes: string[] = [];
  if (l.titre) lignes.push(l.titre);
  if (l.description) lignes.push(l.description);
  if (l.titres.length) lignes.push("", "Ce que le site met en avant :", ...l.titres.slice(0, 8).map((t) => `- ${t}`));
  return lignes.join("\n").trim();
}

// --- Lecture réelle ---

// Adresses qui ne doivent jamais être lues depuis le serveur : boucle locale, réseaux privés, lien local, métadonnées.
export function adresseInterdite(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    if (v4) return adresseInterdite(v4[1]);
    return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || v.startsWith("ff") || v.startsWith("::ffff:") || v.startsWith("64:ff9b:");
  }
  return true;
}

async function verifier(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ErreurLecture("Seules les adresses http et https sont lues.");
  if (url.username || url.password) throw new ErreurLecture("Adresse refusée.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new ErreurLecture("Port refusé.");
  const hote = url.hostname.replace(/^\[|\]$/g, "");
  let adresses: string[];
  try {
    adresses = net.isIP(hote) ? [hote] : (await lookup(hote, { all: true })).map((a) => a.address);
  } catch {
    throw new ErreurLecture("Ce nom de domaine est introuvable.");
  }
  if (!adresses.length || adresses.some(adresseInterdite)) throw new ErreurLecture("Cette adresse n'est pas un site public.");
}

// Récupère une page en suivant les redirections une à une, chaque étape étant revérifiée.
// Limite connue : le nom est résolu une seconde fois au moment de la requête.
async function recuperer(adresse: string, types: RegExp): Promise<{ texte: string; adresse: string }> {
  let url = new URL(adresse);
  for (let saut = 0; saut <= MAX_REDIRECTIONS; saut++) {
    await verifier(url);
    let reponse: Response;
    try {
      reponse = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(DELAI),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; lecteur-de-site)", Accept: "text/html,text/css;q=0.9,*/*;q=0.5", "Accept-Language": "fr,en;q=0.8" },
      });
    } catch {
      throw new ErreurLecture("Le site ne répond pas.");
    }
    if (reponse.status >= 300 && reponse.status < 400) {
      const suite = reponse.headers.get("location");
      await reponse.body?.cancel();
      if (!suite) throw new ErreurLecture("Redirection illisible.");
      url = new URL(suite, url);
      continue;
    }
    if (!reponse.ok) throw new ErreurLecture(`Le site a répondu par une erreur (${reponse.status}).`);
    if (!types.test(reponse.headers.get("content-type") ?? "")) throw new ErreurLecture("Cette adresse ne renvoie pas une page lisible.");
    const morceaux: Buffer[] = [];
    let taille = 0;
    for await (const m of reponse.body as any) {
      taille += m.length;
      if (taille > TAILLE_MAX) break;
      morceaux.push(Buffer.from(m));
    }
    return { texte: Buffer.concat(morceaux).toString("utf8"), adresse: url.href };
  }
  throw new ErreurLecture("Trop de redirections.");
}

export const lireSite: Lecteur = async (adresse) => {
  const page = await recuperer(adresse, /html/i);
  const feuilles: string[] = [];
  for (const lien of feuillesDeStyle(page.texte, page.adresse)) {
    try {
      feuilles.push((await recuperer(lien, /css|text\/plain/i)).texte);
    } catch {}
  }
  return extraire(page.texte, feuilles, page.adresse);
};
