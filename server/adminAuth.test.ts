import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      cookie: () => {},
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
  };
}

describe("auth.adminLogin", () => {
  it("rejects invalid credentials", async () => {
    const caller = appRouter.createCaller(createPublicContext());
    await expect(
      caller.auth.adminLogin({ username: "no-such-user", password: "wrong" })
    ).rejects.toThrowError();
  });

  it("adminMe returns null without a session", async () => {
    const caller = appRouter.createCaller(createPublicContext());
    const result = await caller.auth.adminMe();
    expect(result).toBeNull();
  });
});
