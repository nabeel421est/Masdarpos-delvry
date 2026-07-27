import { defineConfig } from "vitest/config";
import path from "path";

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    include: ["server/**/*.test.ts", "server/**/*.spec.ts"],
    testTimeout: 20000,
    hookTimeout: 60000,
    // ملفات الاختبار تتشارك قاعدة بيانات حقيقية ومفاتيح إعدادات مشتركة
    // (app_logo_url, social_links) — التشغيل التسلسلي يمنع السباقات بينها
    fileParallelism: false,
  },
});
