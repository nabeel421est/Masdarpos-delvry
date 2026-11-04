import { z } from "zod";
import { adminSessionProcedure, superadminProcedure } from "../adminProcedures";
import { INTEGRATION_SCOPES, createIntegrationApiKey, getIntegrationApiDailyStats, getIntegrationApiStats, listIntegrationApiKeys, listIntegrationApiLogs, revokeIntegrationApiKey } from "../externalApi";
import { router } from "../_core/trpc";

const scopeSchema = z.enum(INTEGRATION_SCOPES);
const dateRangeSchema = z.object({ startAt: z.number().int().positive(), endAt: z.number().int().positive() }).refine(value => value.endAt > value.startAt, "Invalid date range");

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
    .input(z.object({ days: z.number().int().min(1).max(365).default(30), range: dateRangeSchema.optional() }).optional())
    .query(({ input }) => getIntegrationApiStats(input?.days ?? 30, input?.range ? { startAt: new Date(input.range.startAt), endAt: new Date(input.range.endAt) } : undefined)),
  apiDailyStats: superadminProcedure
    .input(dateRangeSchema)
    .query(({ input }) => getIntegrationApiDailyStats({ startAt: new Date(input.startAt), endAt: new Date(input.endAt) })),
  apiLogs: superadminProcedure
    .input(z.object({ search: z.string().trim().max(120).optional(), statusCode: z.number().int().min(100).max(599).optional(), startAt: z.number().int().positive().optional(), endAt: z.number().int().positive().optional(), limit: z.number().int().min(1).max(500).default(100) }).optional())
    .query(({ input }) => listIntegrationApiLogs({ search: input?.search, statusCode: input?.statusCode, startAt: input?.startAt ? new Date(input.startAt) : undefined, endAt: input?.endAt ? new Date(input.endAt) : undefined, limit: input?.limit ?? 100, v2Only: true })),
  scopes: adminSessionProcedure.query(() => ({ scopes: INTEGRATION_SCOPES })),
});
