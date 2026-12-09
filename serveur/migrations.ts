// Applique les migrations manquantes, dans l'ordre des noms de fichier.
// Chaque migration inscrit elle-même sa version dans creative.schema_migrations.
// La base passée doit tenir une seule connexion (transaction par migration).
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Requeteur } from "./base.ts";

export type Migrable = Requeteur & { executer: (sql: string) => Promise<void> };

const DOSSIER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export async function appliquerMigrations(base: Migrable, dossier = DOSSIER): Promise<string[]> {
  const existe = await base.query("SELECT to_regclass('creative.schema_migrations') AS t");
  const faites = new Set<string>(
    existe.rows[0].t ? (await base.query("SELECT version FROM creative.schema_migrations")).rows.map((r) => r.version) : [],
  );
  const fichiers = (await readdir(dossier)).filter((f) => f.endsWith(".sql")).sort();
  const appliquees: string[] = [];
  for (const fichier of fichiers) {
    const version = fichier.replace(/\.sql$/, "");
    if (faites.has(version)) continue;
    const sql = await readFile(path.join(dossier, fichier), "utf8");
    await base.executer("BEGIN");
    try {
      await base.executer(sql);
      await base.executer("COMMIT");
    } catch (e) {
      await base.executer("ROLLBACK").catch(() => {});
      throw new Error(`Migration ${version} refusée : ${(e as Error).message}`);
    }
    appliquees.push(version);
  }
  return appliquees;
}
