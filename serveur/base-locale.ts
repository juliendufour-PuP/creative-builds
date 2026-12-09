// Base PostgreSQL embarquée (PGlite), pour le poste de développement et les tests.
// Sans dossier, la base vit en mémoire. Jamais utilisée sur le VPS.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Migrable } from "./migrations.ts";

export async function creerBaseLocale(dossier?: string): Promise<Migrable & { fermer: () => Promise<void> }> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dossier) await mkdir(path.dirname(dossier), { recursive: true });
  const db = new PGlite(dossier);
  return {
    query: async (texte, valeurs) => {
      const r = await db.query(texte, valeurs as any[]);
      return { rows: r.rows as any[], rowCount: r.affectedRows ?? r.rows.length };
    },
    executer: async (sql) => {
      await db.exec(sql);
    },
    fermer: () => db.close(),
  };
}
