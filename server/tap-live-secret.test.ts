import { describe, expect, it } from "vitest";

describe("Tap Live secret configuration", () => {
  it("authenticates against Tap charges read endpoint without creating a charge", async () => {
    const secret = process.env.TAP_PAYMENTS_LIVE_SECRET_KEY;
    expect(secret, "TAP_PAYMENTS_LIVE_SECRET_KEY must be configured").toMatch(/^sk_live_/);

    const response = await fetch("https://api.tap.company/v2/charges/?limit=1", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secret}`,
        Accept: "application/json",
      },
    });

    expect(response.status, await response.text()).toBeLessThan(500);
    expect(response.status).not.toBe(401);
    expect(response.status).not.toBe(403);
  }, 15_000);
});
