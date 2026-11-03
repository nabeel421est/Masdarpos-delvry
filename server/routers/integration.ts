import { z } from "zod";
import { adminSessionProcedure, superadminProcedure } from "../adminProcedures";
import { INTEGRATION_SCOPES, createIntegrationApiKey, getIntegrationApiStats, listIntegrationApiKeys, listIntegrationApiLogs, revokeIntegrationApiKey } from "../externalApi";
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
  apiStats: superadminProcedure
    .input(z.object({ days: z.number().int().min(1).max(365).default(30) }).optional())
    .query(({ input }) => getIntegrationApiStats(input?.days ?? 30)),
  apiLogs: superadminProcedure
    .input(z.object({ search: z.string().trim().max(120).optional(), statusCode: z.number().int().min(100).max(599).optional(), limit: z.number().int().min(1).max(500).default(100) }).optional())
    .query(({ input }) => listIntegrationApiLogs({ search: input?.search, statusCode: input?.statusCode, limit: input?.limit ?? 100 })),
  scopes: adminSessionProcedure.query(() => ({ scopes: INTEGRATION_SCOPES })),
});
