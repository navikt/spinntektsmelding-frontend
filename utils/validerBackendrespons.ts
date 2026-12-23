import type { z } from 'zod';

export default function validerBackendrespons<T>(schema: z.ZodType<T>, data: unknown, feilmelding: string): T {
  const resultat = schema.safeParse(data);
  if (!resultat.success) {
    throw new Error(feilmelding);
  }
  return resultat.data;
}
