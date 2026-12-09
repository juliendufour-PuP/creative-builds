// Applique les migrations manquantes, dans l'ordre des noms de fichier.
// Usage : DATABASE_URL_ADMIN=... npm run migrer   (rôle propriétaire, jamais le rôle d'exécution)
// Chaque migration inscrit elle-même sa version dans creative.schema_migrations.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const DOSSIER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");
const url = process.env.DATABASE_URL_ADMIN;
if (!url) {
  console.error("DATABASE_URL_ADMIN manquant");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, application_name: "creative-builds-migrations" });
await client.connect();
try {
  const existe = await client.query("SELECT to_regclass('creative.schema_migrations') AS t");
  const faites = new Set<string>(
    existe.rows[0].t ? (await client.query("SELECT version FROM creative.schema_migrations")).rows.map((r) => r.version) : [],
  );
  const fichiers = (await readdir(DOSSIER)).filter((f) => f.endsWith(".sql")).sort();
  let appliquees = 0;
  for (const fichier of fichiers) {
    const version = fichier.replace(/\.sql$/, "");
    if (faites.has(version)) continue;
    const sql = await readFile(path.join(DOSSIER, fichier), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${version} refusée : ${(e as Error).message}`);
    }
    console.log(`Appliquée : ${version}`);
    appliquees++;
  }
  console.log(appliquees ? `${appliquees} migration(s) appliquée(s).` : "Base déjà à jour.");
} finally {
  await client.end();
}
