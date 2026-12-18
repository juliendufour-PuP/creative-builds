import { test } from "node:test";
import assert from "node:assert/strict";
import { interditsPresents, listerInterdits, lireConcept } from "./redaction.ts";
import { environnement, lireReponse, messageErreur } from "./moteur-claude-code.ts";

test("interdits : une ligne, une virgule ou un point-virgule par entrée, sans doublon", () => {
  assert.deepEqual(listerInterdits("miracle\n anti-âge ; Miracle,\n\ngaranti"), ["miracle", "anti-âge", "garanti"]);
  assert.deepEqual(listerInterdits(undefined), []);
});

test("interdits : mot entier, sans accent ni casse", () => {
  const liste = ["miracle", "anti-âge", "prix cassé"];
  assert.deepEqual(interditsPresents("Un effet MIRACULEUX", liste), []);
  assert.deepEqual(interditsPresents("L'effet miracle du matin", liste), ["miracle"]);
  assert.deepEqual(interditsPresents("Soin ANTI-AGE", liste), ["anti-âge"]);
  assert.deepEqual(interditsPresents("Nos prix  cassé !", liste), ["prix cassé"]);
  assert.deepEqual(interditsPresents("La meilleure forêt, les meilleurs prix", ["meilleur"]), ["meilleur"]);
  assert.deepEqual(interditsPresents("Des prix cassés", liste), ["prix cassé"]);
  assert.deepEqual(interditsPresents("Biologique", ["bio"]), []);
});

test("réponse de concept contrôlée : 3 hooks, guillemets retirés, champs obligatoires", () => {
  const c = lireConcept({ motivation: " Confiance ", frein: "Peur", benefice: "Éclat", description: "", hooks: ["« Un »", "\"Deux\"", "Trois"] });
  assert.deepEqual(c.hooks, ["Un", "Deux", "Trois"]);
  assert.equal(c.motivation, "Confiance");
  assert.throws(() => lireConcept({ motivation: "x", frein: "y", benefice: "z", description: "", hooks: ["a", "b"] }), /inutilisable/);
  assert.throws(() => lireConcept({ motivation: "", frein: "y", benefice: "z", description: "", hooks: ["a", "b", "c"] }), /inutilisable/);
});

test("Claude Code : la clé d'API et les fournisseurs cloud sont retirés de l'environnement", () => {
  const env = environnement({ PATH: "/bin", ANTHROPIC_API_KEY: "x", ANTHROPIC_AUTH_TOKEN: "y", CLAUDE_CODE_USE_BEDROCK: "1", HOME: "/h" });
  assert.deepEqual(env, { PATH: "/bin", HOME: "/h" });
});

test("Claude Code : sortie structurée lue, erreurs traduites", () => {
  const ok = JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "{}", structured_output: { hook: "Bonjour" } });
  assert.deepEqual(lireReponse({ code: 0, sortie: ok, erreurs: "" }), { hook: "Bonjour" });
  const sansStructure = JSON.stringify({ type: "result", subtype: "success", is_error: false, result: '{"hook":"Salut"}' });
  assert.deepEqual(lireReponse({ code: 0, sortie: sansStructure, erreurs: "" }), { hook: "Salut" });
  const limite = JSON.stringify({ type: "result", subtype: "success", is_error: true, result: "Claude AI usage limit reached|1766070000" });
  assert.throws(() => lireReponse({ code: 1, sortie: limite, erreurs: "" }), /limite d'usage/);
  assert.throws(() => lireReponse({ code: 1, sortie: "", erreurs: "Invalid API key · Please run /login" }), /pas connecté/);
  assert.match(messageErreur("Error: something odd\nstack"), /something odd/);
});
