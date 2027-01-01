import { router } from "../_core/trpc";
import { adminSessionProcedure } from "../adminProcedures";
import { reachSmartlife } from "../smartlife/client";

export const smartlifeRouter = router({
  reach: adminSessionProcedure.query(() => reachSmartlife()),
});
