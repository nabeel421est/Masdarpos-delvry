import { z } from "zod";
import { adminSessionProcedure, superadminProcedure } from "../adminProcedures";
import { INTEGRATION_SCOPES, createIntegrationApiKey, listIntegrationApiKeys, revokeIntegrationApiKey } from "../externalApi";
import { router } from "../_core/trpc";

const scopeSchema = z.enum(INTEGRATION_SCOPES);

export const integrationRouter = router({
  listApiKeys: superadminProcedure.query(async () => {
    const rows = await listIntegrationApiKeys();
    return rows.map(row => ({ ...row, scopes: JSON.parse(row.scopes) as string[] }));
  }),
  createApiKey: superadminProcedure
    .input(z.object({
      name: z.string().trim().min(2).max(120),
      scopes: z.array(scopeSchema).min(1).max(INTEGRATION_SCOPES.length),
      expiresAt: z.number().int().positive().nullable().optional(),
    }))
    .mutation(async ({ input }) => {
      const result = await createIntegrationApiKey({ name: input.name, scopes: input.scopes, expiresAt: input.expiresAt ? new Date(input.expiresAt) : null });
      return { ...result, warning: "احفظ المفتاح الآن؛ لن يتم عرضه مرة أخرى بعد هذه الاستجابة." };
    }),
  revokeApiKey: superadminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      await revokeIntegrationApiKey(input.id);
      return { success: true };
    }),
  scopes: adminSessionProcedure.query(() => ({ scopes: INTEGRATION_SCOPES })),
});
