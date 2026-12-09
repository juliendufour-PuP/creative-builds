// Applique les migrations manquantes sur la base du VPS.
// Usage : DATABASE_URL_ADMIN=... npm run migrer   (rôle propriétaire, jamais le rôle d'exécution)
import pg from "pg";
import { appliquerMigrations } from "../serveur/migrations.ts";

const url = process.env.DATABASE_URL_ADMIN;
if (!url) {
  console.error("DATABASE_URL_ADMIN manquant");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, application_name: "creative-builds-migrations" });
await client.connect();
try {
  const appliquees = await appliquerMigrations({
    query: (texte, valeurs) => client.query(texte, valeurs as any[]),
    executer: async (sql) => {
      await client.query(sql);
    },
  });
  for (const version of appliquees) console.log(`Appliquée : ${version}`);
  console.log(appliquees.length ? `${appliquees.length} migration(s) appliquée(s).` : "Base déjà à jour.");
} finally {
  await client.end();
}
