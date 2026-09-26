import { describe, expect, it } from "vitest";
import { testTapConnection } from "./tapPayments";

describe("Tap Live secret configuration", () => {
  it("authenticates against Tap charges read endpoint without creating a charge", async () => {
    const secret = process.env.TAP_PAYMENTS_LIVE_SECRET_KEY;
    expect(secret, "TAP_PAYMENTS_LIVE_SECRET_KEY must be configured").toMatch(
      /^sk_live_/
    );

    await expect(
      testTapConnection({ secret, environment: "live" })
    ).resolves.toMatchObject({ ok: true, environment: "live" });
  }, 15_000);
});
