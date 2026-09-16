import { describe, expect, it } from "vitest";
import {
  classifyCustomer,
  isTestCustomerName,
  isTestAccount,
  isTestDriverName,
  isTestDriverUsername,
  isTestPhone,
} from "./testDataCleanup";

describe("تصنيف أسماء مستخدمي المناديب", () => {
  it("يصنّف rsgdrva كحساب تجريبي", () => {
    expect(isTestDriverUsername("rsgdrva254113")).toBe(true);
    expect(isTestDriverUsername("RSGDRVA123")).toBe(true);
  });

  it("يحمي rsgdrvb الخاص بمناديب الطلبات الخارجية", () => {
    expect(isTestDriverUsername("rsgdrvb516571")).toBe(false);
    expect(isTestDriverUsername("Nabeel421")).toBe(false);
  });
});

describe("تصنيف أسماء العملاء التجريبيين", () => {
  it("يتعرّف على أسماء الاختبار العربية المولّدة", () => {
    const testNames = [
      "عميل اختبار",
      "عميل إلغاء",
      "عميل آخر",
      "عميل معدَّل",
      "عميل تقييم",
      "عميل عنوان",
      "عميل فاتورة",
      "عميل تحويل 581786",
      "عميل فروع 692511",
      "عميل توفر 781708",
      "عميل مراحل",
      "عميل استرجاع k-Gb",
    ];
    for (const name of testNames) {
      expect(isTestCustomerName(name), name).toBe(true);
    }
  });

  it("يتعرّف على الأسماء التقنية الإنجليزية", () => {
    expect(isTestCustomerName("extras_cust_ms4u1i2w")).toBe(true);
    expect(isTestCustomerName("Test Preview")).toBe(true);
    expect(isTestCustomerName("qa-user")).toBe(true);
    expect(isTestCustomerName("demo_account")).toBe(true);
  });

  it("لا يصنّف الأسماء البشرية الحقيقية كتجريبية", () => {
    const realNames = ["نبيل اليافعي", "ام محسن", "نبيل الديري", "أحمد علي", "فاطمة السيد"];
    for (const name of realNames) {
      expect(isTestCustomerName(name), name).toBe(false);
    }
  });

  it("يتجاهل الأسماء الفارغة", () => {
    expect(isTestCustomerName("")).toBe(false);
    expect(isTestCustomerName("   ")).toBe(false);
  });
});

describe("تصنيف أرقام الهواتف", () => {
  it("يقبل الأرقام الدولية الحقيقية", () => {
    expect(isTestPhone("+97333633794")).toBe(false);
    expect(isTestPhone("+97333457983")).toBe(false);
    expect(isTestPhone("+966568888533")).toBe(false);
  });

  it("يرفض الأرقام الدولية بطول غير منطقي", () => {
    expect(isTestPhone("+973378733100")).toBe(false); // 12 رقماً — مقبول
    expect(isTestPhone("+9733")).toBe(true); // قصير جداً
    expect(isTestPhone("+9733363379412345")).toBe(true); // طويل جداً
  });

  it("يصنّف الأرقام المحلية المُصطنعة كتجريبية", () => {
    expect(isTestPhone("07253550762")).toBe(true);
    expect(isTestPhone("059373248199")).toBe(true);
    expect(isTestPhone("07917701419")).toBe(true);
  });

  it("لا يصنّف الأرقام المحلية القصيرة المعتادة كتجريبية", () => {
    expect(isTestPhone("33633794")).toBe(false);
    expect(isTestPhone("0501234567")).toBe(false); // 10 أرقام
  });
});

describe("تصنيف أسماء المناديب", () => {
  it("يتعرّف على مناديب الاختبار", () => {
    expect(isTestDriverName("مندوب اختبار")).toBe(true);
    expect(isTestDriverName("مندوب تجريبي")).toBe(true);
    expect(isTestDriverName("qa_driver")).toBe(true);
  });

  it("لا يصنّف أسماء المناديب الحقيقية", () => {
    expect(isTestDriverName("علي حسن")).toBe(false);
    expect(isTestDriverName("مندوب المنامة")).toBe(false);
  });
});

describe("تصنيف الحسابات التجريبية", () => {
  it("يتعرّف على الحسابات التجريبية ويحمي الحسابات البشرية", () => {
    expect(isTestAccount("demo_cashier")).toBe(true);
    expect(isTestAccount("مستخدم اختبار")).toBe(true);
    expect(isTestAccount("admin")).toBe(false);
    expect(isTestAccount("أحمد علي")).toBe(false);
  });
});

describe("classifyCustomer — حماية العملاء الحقيقيين", () => {
  it("يحمي أي عميل له طلبات حقيقية حتى لو كان اسمه اختبارياً", () => {
    const v = classifyCustomer({
      id: 1,
      name: "عميل اختبار",
      phone: "07253550762",
      realOrdersCount: 3,
    });
    expect(v.isTest).toBe(false);
    expect(v.reason).toBe("real_orders");
  });

  it("يحمي العميل المسجّل فعلياً (اسم بشري + رقم دولي، بلا طلبات)", () => {
    const v = classifyCustomer({
      id: 2,
      name: "ام محسن",
      phone: "+97333457983",
      realOrdersCount: 0,
    });
    expect(v.isTest).toBe(false);
    expect(v.reason).toBe("looks_registered");
  });

  it("يحمي نبيل اليافعي (له طلبات حقيقية)", () => {
    const v = classifyCustomer({
      id: 3,
      name: "نبيل اليافعي",
      phone: "+97333633794",
      realOrdersCount: 13,
    });
    expect(v.isTest).toBe(false);
  });

  it("يصنّف العميل التجريبي بالاسم", () => {
    const v = classifyCustomer({
      id: 4,
      name: "عميل استرجاع k-Gb",
      phone: "+97338385819",
      realOrdersCount: 0,
    });
    expect(v.isTest).toBe(true);
    expect(v.reason).toBe("test_name");
  });

  it("يصنّف العميل التجريبي برقم الهاتف المُصطنع", () => {
    const v = classifyCustomer({
      id: 5,
      name: "زائر",
      phone: "07253550762",
      realOrdersCount: 0,
    });
    expect(v.isTest).toBe(true);
    expect(v.reason).toBe("test_phone");
  });
});
