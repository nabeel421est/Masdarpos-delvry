// يتحقق أن اشتقاق البوابة من المسار (المستخدم في شريط "إضافة إلى الشاشة الرئيسية"
// وفي حقن الـ manifest) متسق، وأن اسم التطبيق المعروض للعميل يطابق الاسم المطلوب
// الذي سيظهر تحت الأيقونة على الشاشة الرئيسية.
import { describe, expect, it } from "vitest";
import {
  portalKeyFromPath,
  PORTAL_APP_NAMES,
} from "../client/src/components/AddToHomeScreenBanner";
import { PORTALS } from "./pwaManifest";

describe("a2hs per-portal identity", () => {
  it("maps portal paths to portal keys", () => {
    expect(portalKeyFromPath("/customer")).toBe("customer");
    expect(portalKeyFromPath("/customer/orders")).toBe("customer");
    expect(portalKeyFromPath("/driver")).toBe("driver");
    expect(portalKeyFromPath("/masdar-pos")).toBe("masdarpos");
    expect(portalKeyFromPath("/masdar-pos/register")).toBe("masdarpos");
    expect(portalKeyFromPath("/admin")).toBe("admin");
    expect(portalKeyFromPath("/orders")).toBe("admin");
    expect(portalKeyFromPath("/")).toBe("landing");
  });

  it("does not confuse similar path prefixes", () => {
    expect(portalKeyFromPath("/customersomething")).toBe("admin");
    expect(portalKeyFromPath("/driverx")).toBe("admin");
  });

  it("shows the same app name the manifest installs", () => {
    expect(PORTAL_APP_NAMES.customer).toBe(PORTALS.customer.name);
    expect(PORTAL_APP_NAMES.driver).toBe(PORTALS.driver.name);
    expect(PORTAL_APP_NAMES.admin).toBe(PORTALS.admin.name);
    expect(PORTAL_APP_NAMES.masdarpos).toBe(PORTALS.masdarpos.name);
  });

  it("declares a distinct app name per portal", () => {
    const names = ["customer", "driver", "admin", "masdarpos"].map((k) => PORTAL_APP_NAMES[k]);
    expect(new Set(names).size).toBe(4);
  });
});
