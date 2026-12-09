// Erreur portée jusqu'à la réponse de l'API : code HTTP, message lisible, et champs à corriger s'il y en a.
export class ErreurMetier extends Error {
  code: number;
  champs?: Record<string, string>;
  constructor(code: number, message: string, champs?: Record<string, string>) {
    super(message);
    this.code = code;
    this.champs = champs;
  }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
