// Accès à la base (schéma « creative » du Supabase du VPS), avec le rôle d'exécution creative_builds.
import pg from "pg";

export type Requeteur = { query: (texte: string, valeurs?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };

export function creerBase(url: string) {
  // Les dates SQL restent des chaînes « AAAA-MM-JJ » (pas de décalage de fuseau).
  pg.types.setTypeParser(1082, (v: string) => v);
  pg.types.setTypeParser(1700, (v: string) => (v == null ? null : Number(v)));
  pg.types.setTypeParser(20, (v: string) => Number(v));
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 30000, application_name: "creative-builds" });
  pool.on("error", (e) => console.error("Base :", e.message));
  return {
    query: (texte: string, valeurs?: unknown[]) => pool.query(texte, valeurs as any[]),
    async transaction<T>(fn: (r: Requeteur) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const resultat = await fn({ query: (t, v) => client.query(t, v as any[]) });
        await client.query("COMMIT");
        return resultat;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    fermer: () => pool.end(),
  };
}

export type Base = ReturnType<typeof creerBase>;

// Sans DATABASE_URL (poste de développement sans base) : l'application démarre, et la santé signale la base absente.
export const baseAbsente: Requeteur = {
  query: async () => {
    throw new Error("DATABASE_URL manquant");
  },
};
