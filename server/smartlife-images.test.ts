import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { fetchSmartlifeImage } from "./smartlifeImages";

describe("smartlife product images", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects anything but a plain image file name", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const name of ["../config.png", "https://example.com/a.png", "a/b.jpg", "a.php", "a.jpg?x=1"]) {
      await expect(fetchSmartlifeImage(name)).rejects.toThrow();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shrinks large photos to 1000 pixels webp", async () => {
    const photo = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#a33" } }).jpeg().toBuffer();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array(photo))));
    const meta = await sharp(await fetchSmartlifeImage("abc123.jpg")).metadata();
    expect(meta).toMatchObject({ format: "webp", width: 1000, height: 667 });
  });
});
