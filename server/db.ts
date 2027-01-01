import {
  and,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { createDatabase } from "./dbConnection";
import {
  isTestOrderNumber,
  TEST_ORDER_PREFIX,
  TEST_STORE_ORDER_PREFIX,
} from "./orderNumber";
import {
  classifyCustomer,
  isTestAccount,
  isTestDriverName,
  isTestDriverUsername,
} from "./testDataCleanup";
import {
  admins,
  appSettings,
  bannerSlides,
  branches,
  Customer,
  Driver,
  driverLocationHistory,
  type InsertBannerSlide,
  InsertCustomer,
  InsertDriver,
  InsertNotification,
  InsertOrder,
  InsertRating,
  Order,
  type InsertBranch,
  customers,
  phoneVerifications,
  conversationMessages,
  drivers,
  notifications,
  smartAlertHistory,
  orderReassignments,
  orders,
  ratings,
  sessions,
  users,
  storeProducts,
  type InsertStoreProduct,
  storeProductSuppliers,
  storeProductCompositeItems,
  inventoryMovements,
  purchaseOrders,
  purchaseOrderItems,
  storeCategories,
  type InsertStoreCategory,
  saleUsageLog,
  type InsertAdmin,
  type InsertUser,
  coupons,
  couponUsageLog,
  deliveryZones,
  posCashRegisterShifts,
  posSaleDrafts,
  posSaleCancellationAudits,
  posSales,
  posTerminals,
  posTerminalSettings,
  posTerminalSettingsAudit,
  customerAdminProfileAudits,
  customerAccountEntries,
  driverDelayWhatsAppAlerts,
  whatsappMessageTemplates,
  whatsappInvoiceSendLogs,
  paymentTransactions,
  type PaymentTransaction,
  taxSettings,
  taxPayments,
  taxDeclarations,
  rewardPrograms,
  rewardLedger,
  rewardRedemptions,
  type InsertRewardProgram,
  type RewardProgram,
  type TaxSettings,
  type InsertPosSale,
  type InsertPosSaleDraft,
  type InsertPosSaleCancellationAudit,
  trialRequests,
  type InsertTrialRequest,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import {
  calculateClassifiedTax,
  calculateTax,
  formatTaxAmount,
  normalizeTaxRate,
  type TaxBreakdown,
} from "./services/taxEngine";

let _db: ReturnType<typeof createDatabase> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = createDatabase(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function createTrialRequest(data: InsertTrialRequest) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(trialRequests).values(data);
  return { id: Number(result[0].insertId) };
}

// ==================== USERS (Admin via Manus OAuth) ====================
export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required");
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    const value = user[field];
    if (value === undefined) continue;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
  await db
    .insert(users)
    .values(values)
    .onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);
  return result[0];
}

// ==================== ADMINS (custom username/password auth) ====================
export async function getAdminByUsername(username: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(admins)
    .where(eq(admins.username, username))
    .limit(1);
  return result[0];
}

export async function getAdminById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(admins)
    .where(eq(admins.id, id))
    .limit(1);
  return result[0];
}

export async function createAdmin(data: InsertAdmin) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(admins).values(data);
  return result[0].insertId;
}

export async function updateAdminPassword(id: number, passwordHash: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(admins).set({ passwordHash }).where(eq(admins.id, id));
}

// ==================== SYSTEM USERS (إدارة مستخدمي النظام والصلاحيات) ====================
export async function listAdmins() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: admins.id,
      name: admins.name,
      username: admins.username,
      isActive: admins.isActive,
      role: admins.role,
      permissions: admins.permissions,
      posShiftApprovalBranchIds: admins.posShiftApprovalBranchIds,
      posCashierBranchId: admins.posCashierBranchId,
      createdAt: admins.createdAt,
    })
    .from(admins)
    .orderBy(admins.id);
}

export async function updateAdminUser(
  id: number,
  data: Partial<
    Pick<
      InsertAdmin,
      | "name"
      | "username"
      | "isActive"
      | "role"
      | "permissions"
      | "posShiftApprovalBranchIds"
      | "posCashierBranchId"
      | "passwordHash"
    >
  >
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(admins).set(data).where(eq(admins.id, id));
}

export async function deleteAdminUser(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .delete(sessions)
    .where(and(eq(sessions.userType, "admin"), eq(sessions.userId, id)));
  await db.delete(admins).where(eq(admins.id, id));
}

// تعيين/إلغاء منصب مشرف المناديب
export async function setDriverSupervisor(
  driverId: number,
  isSupervisor: boolean
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // عند إلغاء المنصب تُمسح منطقة الإشراف أيضاً
  await db
    .update(drivers)
    .set(
      isSupervisor ? { isSupervisor } : { isSupervisor, supervisorArea: null }
    )
    .where(eq(drivers.id, driverId));
}

export async function setDriverSupervisorArea(
  driverId: number,
  area: string | null
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(drivers)
    .set({ supervisorArea: area })
    .where(eq(drivers.id, driverId));
}

// ==================== DRIVERS ====================
export async function getAllDrivers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(drivers).orderBy(desc(drivers.createdAt));
}

export async function getActiveDrivers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(drivers).where(eq(drivers.isActive, true));
}

export async function getDriverById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(drivers)
    .where(eq(drivers.id, id))
    .limit(1);
  return result[0];
}

export async function getDriverByUsername(username: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(drivers)
    .where(eq(drivers.username, username))
    .limit(1);
  return result[0];
}

export async function createDriver(data: InsertDriver) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(drivers).values(data);
  return result[0].insertId;
}

export async function updateDriver(id: number, data: Partial<InsertDriver>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(drivers).set(data).where(eq(drivers.id, id));
}

export async function updateDriverLocation(
  id: number,
  lat: number,
  lng: number
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(drivers)
    .set({
      currentLat: String(lat),
      currentLng: String(lng),
      lastLocationUpdate: new Date(),
      isOnline: true,
    })
    .where(eq(drivers.id, id));
}

// حفظ نقطة في سجل تحركات المندوب (مع تباعد زمني لتفادي التضخم) وتنظيف النقاط الأقدم من 24 ساعة
export async function recordDriverLocationPoint(
  driverId: number,
  lat: number,
  lng: number
) {
  const db = await getDb();
  if (!db) return;
  // آخر نقطة مسجلة لهذا المندوب
  const last = await db
    .select()
    .from(driverLocationHistory)
    .where(eq(driverLocationHistory.driverId, driverId))
    .orderBy(desc(driverLocationHistory.recordedAt), desc(driverLocationHistory.id))
    .limit(1);
  const now = Date.now();
  if (last.length > 0) {
    const lastPoint = last[0];
    const elapsedMs = now - new Date(lastPoint.recordedAt).getTime();
    const latDiff = Math.abs(Number(lastPoint.lat) - lat);
    const lngDiff = Math.abs(Number(lastPoint.lng) - lng);
    const moved = latDiff > 0.0001 || lngDiff > 0.0001; // ~11 متر
    // نسجل فقط إذا مرّت 20 ثانية على الأقل، أو تحرك المندوب مسافة ملموسة
    if (elapsedMs < 20_000 && !moved) return;
  }
  await db.insert(driverLocationHistory).values({
    driverId,
    lat: String(lat),
    lng: String(lng),
  });
  // تنظيف النقاط الأقدم من 24 ساعة لهذا المندوب
  const cutoff = new Date(now - 24 * 60 * 60 * 1000);
  await db
    .delete(driverLocationHistory)
    .where(
      and(
        eq(driverLocationHistory.driverId, driverId),
        lte(driverLocationHistory.recordedAt, cutoff)
      )
    );
}

// جلب نقاط مسار المندوب خلال الساعات الأخيرة مرتبة تصاعدياً
export async function getDriverPath(driverId: number, sinceHours = 8) {
  const db = await getDb();
  if (!db) return [];
  const since = new Date(Date.now() - sinceHours * 60 * 60 * 1000);
  const rows = await db
    .select()
    .from(driverLocationHistory)
    .where(
      and(
        eq(driverLocationHistory.driverId, driverId),
        gte(driverLocationHistory.recordedAt, since)
      )
    )
    .orderBy(driverLocationHistory.recordedAt, driverLocationHistory.id)
    .limit(500);
  return rows;
}

// أحداث طلبات المندوب (استلام/تسليم) خلال مدة زمنية لعرضها كأيقونات على مسار الخريطة
export async function getDriverOrderEvents(driverId: number, sinceHours = 8) {
  const db = await getDb();
  if (!db) return [];
  const since = new Date(Date.now() - sinceHours * 60 * 60 * 1000);
  const rows = await db
    .select({
      orderId: orders.id,
      orderNumber: orders.orderNumber,
      pickedUpAt: orders.pickedUpAt,
      deliveredAt: orders.deliveredAt,
      pickupEventLat: orders.pickupEventLat,
      pickupEventLng: orders.pickupEventLng,
      deliveryEventLat: orders.deliveryEventLat,
      deliveryEventLng: orders.deliveryEventLng,
      customerName: customers.name,
    })
    .from(orders)
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .where(
      and(
        eq(orders.driverId, driverId),
        or(
          and(
            gte(orders.pickedUpAt, since),
            sql`${orders.pickupEventLat} IS NOT NULL`
          ),
          and(
            gte(orders.deliveredAt, since),
            sql`${orders.deliveryEventLat} IS NOT NULL`
          )
        )
      )
    )
    .limit(200);
  // تحويل الصفوف إلى قائمة أحداث مسطحة (استلام/تسليم)
  const events: {
    type: "pickup" | "delivery";
    orderId: number;
    orderNumber: string;
    customerName: string | null;
    lat: number;
    lng: number;
    at: Date;
  }[] = [];
  for (const r of rows) {
    if (
      r.pickedUpAt &&
      r.pickedUpAt >= since &&
      r.pickupEventLat &&
      r.pickupEventLng
    ) {
      events.push({
        type: "pickup",
        orderId: r.orderId,
        orderNumber: r.orderNumber,
        customerName: r.customerName,
        lat: Number(r.pickupEventLat),
        lng: Number(r.pickupEventLng),
        at: r.pickedUpAt,
      });
    }
    if (
      r.deliveredAt &&
      r.deliveredAt >= since &&
      r.deliveryEventLat &&
      r.deliveryEventLng
    ) {
      events.push({
        type: "delivery",
        orderId: r.orderId,
        orderNumber: r.orderNumber,
        customerName: r.customerName,
        lat: Number(r.deliveryEventLat),
        lng: Number(r.deliveryEventLng),
        at: r.deliveredAt,
      });
    }
  }
  events.sort((a, b) => a.at.getTime() - b.at.getTime());
  return events;
}

// حساب المسافة بين نقطتين بالكيلومتر (haversine)
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// تقرير المسافة اليومية المقطوعة لكل مندوب خلال آخر N أيام
export async function getDriverDistanceReport(days = 7) {
  const db = await getDb();
  if (!db) return [];
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  since.setHours(0, 0, 0, 0);
  const rows = await db
    .select({
      driverId: driverLocationHistory.driverId,
      lat: driverLocationHistory.lat,
      lng: driverLocationHistory.lng,
      recordedAt: driverLocationHistory.recordedAt,
      driverName: drivers.name,
    })
    .from(driverLocationHistory)
    .innerJoin(drivers, eq(driverLocationHistory.driverId, drivers.id))
    .where(gte(driverLocationHistory.recordedAt, since))
    .orderBy(driverLocationHistory.driverId, driverLocationHistory.recordedAt, driverLocationHistory.id)
    .limit(20000);

  // تجميع: مندوب + يوم → مسافة مقطوعة
  const map = new Map<
    string,
    {
      driverId: number;
      driverName: string;
      day: string;
      distanceKm: number;
      points: number;
    }
  >();
  let prev: (typeof rows)[number] | null = null;
  for (const r of rows) {
    const day = new Date(r.recordedAt).toISOString().slice(0, 10);
    const key = `${r.driverId}|${day}`;
    if (!map.has(key)) {
      map.set(key, {
        driverId: r.driverId,
        driverName: r.driverName ?? "",
        day,
        distanceKm: 0,
        points: 0,
      });
    }
    const entry = map.get(key)!;
    entry.points += 1;
    if (
      prev &&
      prev.driverId === r.driverId &&
      new Date(prev.recordedAt).toISOString().slice(0, 10) === day
    ) {
      const d = haversineKm(
        Number(prev.lat),
        Number(prev.lng),
        Number(r.lat),
        Number(r.lng)
      );
      // تجاهل القفزات غير الواقعية (> 50كم بين نقطتين متتاليتين)
      if (d <= 50) entry.distanceKm += d;
    }
    prev = r;
  }
  return Array.from(map.values())
    .map(e => ({ ...e, distanceKm: Math.round(e.distanceKm * 100) / 100 }))
    .sort((a, b) =>
      a.day === b.day ? b.distanceKm - a.distanceKm : b.day.localeCompare(a.day)
    );
}

export async function setDriverOnlineStatus(id: number, isOnline: boolean) {
  const db = await getDb();
  if (!db) return;
  await db.update(drivers).set({ isOnline }).where(eq(drivers.id, id));
}

// ==================== CUSTOMERS ====================
/**
 * صيغ الرقم المحتملة في قاعدة البيانات، مرتبة من الأقرب لما أُدخل.
 * شاشات الموظفين وواجهة API قد تحفظ الرقم البحريني محلياً (8 خانات)
 * بينما ترسله بوابة العملاء دائماً بصيغة +973.
 */
export function customerPhoneCandidates(phone: string): string[] {
  const raw = phone.trim();
  const digits = raw.replace(/\D/g, "");
  const candidates = new Set<string>([raw]);
  if (digits) {
    const isInternational = raw.startsWith("+") || digits.startsWith("00");
    const clean = digits.startsWith("00") ? digits.slice(2) : digits;
    candidates.add("+" + clean);
    candidates.add(clean);
    candidates.add("00" + clean);
    candidates.add(digits);
    candidates.add("+" + digits);
    if (clean.length === 11 && clean.startsWith("973")) {
      candidates.add(clean.slice(3));
    } else if (clean.length === 8 && !isInternational) {
      candidates.add("+973" + clean);
      candidates.add("973" + clean);
      candidates.add("00973" + clean);
    }
  }
  return Array.from(candidates);
}

export async function getCustomerByPhone(phone: string) {
  const db = await getDb();
  if (!db) return undefined;
  // مطابقة مرنة لصيغ الرقم: كما هو، بدون +، بصيغة دولية، أو بالرقم المحلي البحريني
  const candidates = customerPhoneCandidates(phone);
  const result = await db
    .select()
    .from(customers)
    .where(inArray(customers.phone, candidates));
  // عند وجود أكثر من حساب مطابق نقدّم الصيغة الأقرب لما أُدخل
  return result.sort(
    (a, b) => candidates.indexOf(a.phone) - candidates.indexOf(b.phone)
  )[0];
}

export async function getCustomerById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(customers)
    .where(eq(customers.id, id))
    .limit(1);
  return result[0];
}

export async function createCustomer(data: InsertCustomer) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(customers).values(data);
  return result[0].insertId;
}

export async function updateCustomerPushToken(id: number, pushToken: string) {
  const db = await getDb();
  if (!db) return;
  await db.update(customers).set({ pushToken }).where(eq(customers.id, id));
}

// حفظ رمز استرجاع كلمة المرور للعميل
export async function setCustomerResetCode(
  id: number,
  code: string,
  expiresAt: Date
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(customers)
    .set({ resetCode: code, resetCodeExpiresAt: expiresAt })
    .where(eq(customers.id, id));
}

// ===== التحقق من رقم الواتساب قبل التسجيل =====
// حفظ/تحديث رمز التحقق لرقم هاتف (upsert على الرقم)
export async function upsertPhoneVerification(
  phone: string,
  code: string,
  expiresAt: Date
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .insert(phoneVerifications)
    .values({ phone, code, expiresAt, attempts: 0, verified: false })
    .onDuplicateKeyUpdate({
      set: {
        code,
        expiresAt,
        attempts: 0,
        verified: false,
        createdAt: new Date(),
      },
    });
}

export async function getPhoneVerification(phone: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(phoneVerifications)
    .where(eq(phoneVerifications.phone, phone))
    .limit(1);
  return rows[0] ?? null;
}

export async function incrementPhoneVerificationAttempts(phone: string) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(phoneVerifications)
    .set({ attempts: sql`${phoneVerifications.attempts} + 1` })
    .where(eq(phoneVerifications.phone, phone));
}

export async function markPhoneVerified(phone: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(phoneVerifications)
    .set({ verified: true })
    .where(eq(phoneVerifications.phone, phone));
}

export async function deletePhoneVerification(phone: string) {
  const db = await getDb();
  if (!db) return;
  await db
    .delete(phoneVerifications)
    .where(eq(phoneVerifications.phone, phone));
}

// ===== OTP تسجيل الدخول عبر واتساب =====
export async function upsertLoginOtp(
  phone: string,
  code: string,
  expiresAt: Date
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const { loginOtps } = await import("../drizzle/schema");
  await db
    .insert(loginOtps)
    .values({ phone, code, expiresAt, attempts: 0 })
    .onDuplicateKeyUpdate({
      set: { code, expiresAt, attempts: 0, createdAt: new Date() },
    });
}

export async function getLoginOtp(phone: string) {
  const db = await getDb();
  if (!db) return null;
  const { loginOtps } = await import("../drizzle/schema");
  const rows = await db
    .select()
    .from(loginOtps)
    .where(eq(loginOtps.phone, phone))
    .limit(1);
  return rows[0] ?? null;
}

export async function incrementLoginOtpAttempts(phone: string) {
  const db = await getDb();
  if (!db) return;
  const { loginOtps } = await import("../drizzle/schema");
  await db
    .update(loginOtps)
    .set({ attempts: sql`${loginOtps.attempts} + 1` })
    .where(eq(loginOtps.phone, phone));
}

export async function deleteLoginOtp(phone: string) {
  const db = await getDb();
  if (!db) return;
  const { loginOtps } = await import("../drizzle/schema");
  await db.delete(loginOtps).where(eq(loginOtps.phone, phone));
}

// تحديث كلمة مرور العميل ومسح رمز الاسترجاع
export async function resetCustomerPassword(id: number, passwordHash: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(customers)
    .set({ passwordHash, resetCode: null, resetCodeExpiresAt: null })
    .where(eq(customers.id, id));
}

// قائمة طلبات استرجاع كلمة المرور المعلقة (رمز غير منتهي الصلاحية) للوحة الإدارة
export async function listPendingPasswordResets() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      resetCode: customers.resetCode,
      resetCodeExpiresAt: customers.resetCodeExpiresAt,
    })
    .from(customers)
    .where(
      and(
        isNotNull(customers.resetCode),
        gt(customers.resetCodeExpiresAt, new Date())
      )
    )
    .orderBy(desc(customers.resetCodeExpiresAt));
}

// إلغاء رمز استرجاع معلق (من لوحة الإدارة)
export async function clearCustomerResetCode(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(customers)
    .set({ resetCode: null, resetCodeExpiresAt: null })
    .where(eq(customers.id, id));
}

// تحديث عنوان العميل وموقعه على الخريطة
export async function updateCustomerAddress(
  id: number,
  data: Partial<
    Pick<
      InsertCustomer,
      | "country"
      | "city"
      | "flat"
      | "building"
      | "road"
      | "block"
      | "area"
      | "locationLat"
      | "locationLng"
    >
  >
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(customers).set(data).where(eq(customers.id, id));
}

// جلب جميع العملاء مع عدد الطلبات لكل عميل (للوحة الإدارة)
export async function listAllCustomers() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      preferredLanguage: customers.preferredLanguage,
      country: customers.country,
      city: customers.city,
      flat: customers.flat,
      building: customers.building,
      road: customers.road,
      block: customers.block,
      area: customers.area,
      locationLat: customers.locationLat,
      locationLng: customers.locationLng,
      hasDeferredAccount: customers.hasDeferredAccount,
      deferredBalance: customers.deferredBalance,
      deferredCreditLimit: customers.deferredCreditLimit,
      // اعرض الرصيد الفعلي من السجل حتى لا تبقى قائمة MPos على قيمة مخزنة قديمة.
      rewardPoints: sql<number>`COALESCE((SELECT SUM(${rewardLedger.points}) FROM ${rewardLedger} WHERE ${rewardLedger.customerId} = ${customers.id}), 0)`,
      adminProfile: customers.adminProfile,
      createdAt: customers.createdAt,
      ordersCount: sql<number>`COUNT(${orders.id})`,
    })
    .from(customers)
    .leftJoin(orders, eq(orders.customerId, customers.id))
    .groupBy(customers.id)
    .orderBy(desc(customers.createdAt));
}

// تعديل بيانات العميل من لوحة الإدارة (اسم، هاتف، عنوان، موقع)
export async function adminUpdateCustomer(
  id: number,
  data: Partial<
    Pick<
      InsertCustomer,
      | "name"
      | "phone"
      | "preferredLanguage"
      | "country"
      | "city"
      | "flat"
      | "building"
      | "road"
      | "block"
      | "area"
      | "locationLat"
      | "locationLng"
      | "passwordHash"
      | "hasDeferredAccount"
      | "deferredBalance"
      | "deferredCreditLimit"
      | "adminProfile"
    >
  >
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(customers).set(data).where(eq(customers.id, id));
}

// سجل تدقيق ملف العميل الإداري: يحتفظ بلقطتين قبل التعديل وبعده للرجوع إلى تفاصيل التغيير.
export async function createCustomerAdminProfileAudit(
  data: typeof customerAdminProfileAudits.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(customerAdminProfileAudits).values(data);
  return Number(result[0].insertId);
}

export async function listCustomerAdminProfileAudits(
  customerId: number,
  limit = 30
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(customerAdminProfileAudits)
    .where(eq(customerAdminProfileAudits.customerId, customerId))
    .orderBy(
      desc(customerAdminProfileAudits.changedAt),
      desc(customerAdminProfileAudits.id)
    )
    .limit(limit);
}

export async function getCustomerAdminProfileAuditById(
  customerId: number,
  auditId: number
) {
  const db = await getDb();
  if (!db) return null;
  const [audit] = await db
    .select()
    .from(customerAdminProfileAudits)
    .where(
      and(
        eq(customerAdminProfileAudits.customerId, customerId),
        eq(customerAdminProfileAudits.id, auditId)
      )
    )
    .limit(1);
  return audit ?? null;
}

// ==================== POS SALES ====================
export async function getPosSaleByOfflineId(offlineId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select({
      id: posSales.id,
      invoiceNumber: posSales.invoiceNumber,
      invoicePdfUrl: posSales.invoicePdfUrl,
      total: posSales.total,
      changeAmount: posSales.changeAmount,
    })
    .from(posSales)
    .where(eq(posSales.offlineId, offlineId))
    .limit(1);
  return rows[0];
}

export async function createPosSale(data: InsertPosSale) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(posSales).values(data);
  return Number(result[0].insertId);
}

/** تحفظ المسودة للكاشير نفسه كي تبقى بعد تحديث الصفحة ولا تظهر لمستخدم آخر. */
export async function createPosSaleDraft(data: InsertPosSaleDraft) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(posSaleDrafts).values(data);
  return Number(result[0].insertId);
}

export async function getPosSaleDraftsForCashier(
  terminalId: number,
  cashierAdminId: number
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(posSaleDrafts)
    .where(
      and(
        eq(posSaleDrafts.terminalId, terminalId),
        eq(posSaleDrafts.cashierAdminId, cashierAdminId)
      )
    )
    .orderBy(desc(posSaleDrafts.updatedAt));
}

export async function deletePosSaleDraft(
  id: number,
  terminalId: number,
  cashierAdminId: number
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .delete(posSaleDrafts)
    .where(
      and(
        eq(posSaleDrafts.id, id),
        eq(posSaleDrafts.terminalId, terminalId),
        eq(posSaleDrafts.cashierAdminId, cashierAdminId)
      )
    );
}

/** يسجل لقطة الفاتورة التي ألغيت بعد تحقق الخادم من الرقم السري والمعتمد. */
export async function createPosSaleCancellationAudit(
  data: InsertPosSaleCancellationAudit
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(posSaleCancellationAudits).values(data);
  return Number(result[0].insertId);
}

/** مخصص للمراجعة الإدارية؛ الأحدث أولاً ضمن المحطة المطلوبة. */
export async function listPosSaleCancellationAudits(
  terminalId: number,
  limit = 100
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(posSaleCancellationAudits)
    .where(eq(posSaleCancellationAudits.terminalId, terminalId))
    .orderBy(desc(posSaleCancellationAudits.cancelledAt))
    .limit(limit);
}

export async function getPosDraftCountsByTerminal() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      terminalId: posSaleDrafts.terminalId,
      count: sql<number>`count(*)`,
    })
    .from(posSaleDrafts)
    .groupBy(posSaleDrafts.terminalId);
}

export async function getShiftSalesSummary(shiftId: number) {
  const db = await getDb();
  const emptySummary = {
    salesCount: 0,
    total: "0.000",
    subtotal: "0.000",
    discountTotal: "0.000",
    cashTotal: "0.000",
    benefitTotal: "0.000",
    cardTotal: "0.000",
    transferTotal: "0.000",
    giftTotal: "0.000",
    deferredTotal: "0.000",
    paidTotal: "0.000",
    changeTotal: "0.000",
  };
  if (!db) return emptySummary;
  const sales = await db
    .select({
      total: posSales.total,
      subtotal: posSales.subtotal,
      discount: posSales.discount,
      paymentMethod: posSales.paymentMethod,
      paymentLinesJson: posSales.paymentLinesJson,
      deferredAmount: posSales.deferredAmount,
      paidAmount: posSales.paidAmount,
      changeAmount: posSales.changeAmount,
    })
    .from(posSales)
    .where(and(eq(posSales.shiftId, shiftId), isNull(posSales.returnedAt)));

  const amounts = {
    total: 0,
    subtotal: 0,
    discountTotal: 0,
    cashTotal: 0,
    benefitTotal: 0,
    cardTotal: 0,
    transferTotal: 0,
    giftTotal: 0,
    deferredTotal: 0,
    paidTotal: 0,
    changeTotal: 0,
  };
  const asNumber = (value: unknown) => Number(value ?? 0) || 0;
  const addPayment = (method: string, amount: number) => {
    if (method === "cash") amounts.cashTotal += amount;
    else if (method === "benefit") amounts.benefitTotal += amount;
    else if (["atm", "visa", "mastercard", "apple_pay"].includes(method))
      amounts.cardTotal += amount;
    else if (method === "transfer") amounts.transferTotal += amount;
    else if (method === "gift") amounts.giftTotal += amount;
    else if (method === "deferred") amounts.deferredTotal += amount;
  };

  for (const sale of sales) {
    amounts.total += asNumber(sale.total);
    amounts.subtotal += asNumber(sale.subtotal);
    amounts.discountTotal += asNumber(sale.discount);
    amounts.paidTotal += asNumber(sale.paidAmount);
    amounts.changeTotal += asNumber(sale.changeAmount);
    let lines: Array<{ method?: string; amount?: number }> = [];
    try {
      const parsed = sale.paymentLinesJson
        ? JSON.parse(sale.paymentLinesJson)
        : [];
      if (Array.isArray(parsed)) lines = parsed;
    } catch {
      lines = [];
    }
    if (lines.length) {
      const nonCash = lines.reduce((sum, line) => line.method === "cash" ? sum : sum + asNumber(line.amount), 0);
      for (const line of lines)
        if (line.method !== "cash") addPayment(String(line.method ?? ""), asNumber(line.amount));
      // سطر النقد يحفظ المبلغ المستلم؛ ما يبقى في الصندوق هو المستلم بعد إعادة الباقي.
      if (lines.some(line => line.method === "cash"))
        addPayment("cash", Math.max(0, asNumber(sale.total) - nonCash));
    } else if (sale.paymentMethod === "deferred") {
      addPayment("deferred", asNumber(sale.deferredAmount));
    } else {
      addPayment(sale.paymentMethod, asNumber(sale.total));
    }
  }

  const format = (value: number) => value.toFixed(3);
  return {
    salesCount: sales.length,
    total: format(amounts.total),
    subtotal: format(amounts.subtotal),
    discountTotal: format(amounts.discountTotal),
    cashTotal: format(amounts.cashTotal),
    benefitTotal: format(amounts.benefitTotal),
    cardTotal: format(amounts.cardTotal),
    transferTotal: format(amounts.transferTotal),
    giftTotal: format(amounts.giftTotal),
    deferredTotal: format(amounts.deferredTotal),
    paidTotal: format(amounts.paidTotal),
    changeTotal: format(amounts.changeTotal),
  };
}

/** يجمع مبيعات نقطة البيع الفعلية حسب شريحة الكمية المحفوظة مع كل سطر فاتورة. */
export async function getPosQuantityTierSalesReport() {
  const db = await getDb();
  if (!db) return [];
  const sales = await db
    .select({
      id: posSales.id,
      invoiceNumber: posSales.invoiceNumber,
      itemsJson: posSales.itemsJson,
      createdAt: posSales.createdAt,
    })
    .from(posSales)
    .where(isNull(posSales.returnedAt))
    .orderBy(desc(posSales.createdAt));

  const summary = new Map<
    string,
    {
      productId: number;
      productName: string;
      tierLabel: string;
      unitPrice: number;
      quantity: number;
      revenue: number;
      savings: number;
      invoices: Set<number>;
    }
  >();
  for (const sale of sales) {
    let items: unknown;
    try {
      items = JSON.parse(sale.itemsJson);
    } catch {
      continue;
    }
    if (!Array.isArray(items)) continue;
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      if (
        item.pricingType !== "tiers" ||
        typeof item.productId !== "number" ||
        typeof item.name !== "string" ||
        typeof item.appliedTierLabel !== "string"
      )
        continue;
      const quantity = Number(item.quantity ?? 0);
      const revenue = Number(item.lineTotal ?? 0);
      const savings = Number(item.savedAmount ?? 0);
      const unitPrice = Number(item.unitPrice ?? 0);
      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(revenue) ||
        !Number.isFinite(unitPrice)
      )
        continue;
      const key = `${item.productId}:${item.appliedTierLabel}:${unitPrice}`;
      const existing = summary.get(key) ?? {
        productId: item.productId,
        productName: item.name,
        tierLabel: item.appliedTierLabel,
        unitPrice,
        quantity: 0,
        revenue: 0,
        savings: 0,
        invoices: new Set<number>(),
      };
      existing.quantity += quantity;
      existing.revenue += revenue;
      existing.savings += Number.isFinite(savings) ? savings : 0;
      existing.invoices.add(sale.id);
      summary.set(key, existing);
    }
  }
  return Array.from(summary.values())
    .map(row => ({
      ...row,
      quantity: Number(row.quantity.toFixed(3)),
      revenue: Number(row.revenue.toFixed(3)),
      savings: Number(row.savings.toFixed(3)),
      invoiceCount: row.invoices.size,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

/** يعرض فواتير الوردية الحالية للكاشير مع حالة ترحيلها للنظام الرئيسي. */
export async function listPosSalesForShift(input: {
  terminalId: number;
  shiftId: number;
  limit?: number;
}) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: posSales.id,
      invoiceNumber: posSales.invoiceNumber,
      terminalId: posSales.terminalId,
      shiftId: posSales.shiftId,
      customerId: posSales.customerId,
      customerName: customers.name,
      customerPhone: customers.phone,
      paymentMethod: posSales.paymentMethod,
      paymentLinesJson: posSales.paymentLinesJson,
      subtotal: posSales.subtotal,
      discount: posSales.discount,
      total: posSales.total,
      paidAmount: posSales.paidAmount,
      changeAmount: posSales.changeAmount,
      deferredAmount: posSales.deferredAmount,
      deferredPaidAmount: posSales.deferredPaidAmount,
      itemsJson: posSales.itemsJson,
      invoicePdfUrl: posSales.invoicePdfUrl,
      postedAt: posSales.postedAt,
      postedByAdminId: posSales.postedByAdminId,
      returnedAt: posSales.returnedAt,
      returnStatus: posSales.returnStatus,
      returnedItemsJson: posSales.returnedItemsJson,
      returnNote: posSales.returnNote,
      createdAt: posSales.createdAt,
    })
    .from(posSales)
    .leftJoin(customers, eq(posSales.customerId, customers.id))
    .where(
      and(
        eq(posSales.terminalId, input.terminalId),
        eq(posSales.shiftId, input.shiftId)
      )
    )
    .orderBy(desc(posSales.createdAt), desc(posSales.id))
    .limit(Math.min(Math.max(input.limit ?? 100, 1), 250));
}

export async function getPosSaleForCashier(input: { saleId: number; terminalId: number; shiftId?: number }) {
  const db = await getDb();
  if (!db) return undefined;
  const conditions = [eq(posSales.id, input.saleId), eq(posSales.terminalId, input.terminalId)];
  if (input.shiftId) conditions.push(eq(posSales.shiftId, input.shiftId));
  const rows = await db
    .select({
      id: posSales.id,
      invoiceNumber: posSales.invoiceNumber,
      terminalId: posSales.terminalId,
      shiftId: posSales.shiftId,
      customerId: posSales.customerId,
      customerName: customers.name,
      customerPhone: customers.phone,
      paymentMethod: posSales.paymentMethod,
      paymentLinesJson: posSales.paymentLinesJson,
      subtotal: posSales.subtotal,
      discount: posSales.discount,
      total: posSales.total,
      paidAmount: posSales.paidAmount,
      changeAmount: posSales.changeAmount,
      deferredAmount: posSales.deferredAmount,
      deferredPaidAmount: posSales.deferredPaidAmount,
      itemsJson: posSales.itemsJson,
      invoicePdfUrl: posSales.invoicePdfUrl,
      postedAt: posSales.postedAt,
      returnedAt: posSales.returnedAt,
      returnedByAdminId: posSales.returnedByAdminId,
      returnStatus: posSales.returnStatus,
      returnedItemsJson: posSales.returnedItemsJson,
      returnNote: posSales.returnNote,
      createdAt: posSales.createdAt,
    })
    .from(posSales)
    .leftJoin(customers, eq(posSales.customerId, customers.id))
    .where(and(...conditions))
    .limit(1);
  return rows[0];
}

type PosSaleReturnItemInput = { itemIndex: number; quantity: number };

/** إرجاع كامل أو جزئي لأصناف فاتورة POS ضمن معاملة واحدة. */
export async function returnPosSale(input: {
  saleId: number;
  terminalId: number;
  adminId: number;
  note?: string;
  returnItems?: PosSaleReturnItemInput[];
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.transaction(async tx => {
    const rows = await tx
      .select()
      .from(posSales)
      .where(and(eq(posSales.id, input.saleId), eq(posSales.terminalId, input.terminalId)))
      .limit(1);
    const sale = rows[0];
    if (!sale) throw new Error("فاتورة البيع غير موجودة");
    if (sale.returnedAt || sale.returnStatus === "full") throw new Error("تم إرجاع هذه الفاتورة مسبقاً");
    const { returnBlockedAfterDays } = await import("./erp");
    const blockedAfter = await returnBlockedAfterDays(sale.createdAt);
    if (blockedAfter) throw new Error(`الإرجاع مغلق بعد ${blockedAfter} يوم من تاريخ الفاتورة حسب إعدادات النظام`);

    let rawItems: unknown = [];
    try { rawItems = JSON.parse(sale.itemsJson); } catch { rawItems = []; }
    if (!Array.isArray(rawItems) || rawItems.length === 0) throw new Error("لا تتوفر أصناف قابلة للإرجاع");
    const items = rawItems as Array<Record<string, unknown>>;
    const requested = input.returnItems?.length
      ? input.returnItems
      : items.map((_, itemIndex) => ({ itemIndex, quantity: Math.max(0, Math.round(Number(items[itemIndex]?.quantity ?? items[itemIndex]?.qty ?? 0))) }));
    if (!requested.length) throw new Error("حدد صنفاً واحداً على الأقل للإرجاع");

    const selected = new Map<number, number>();
    for (const entry of requested) {
      if (!Number.isInteger(entry.itemIndex) || entry.itemIndex < 0 || entry.itemIndex >= items.length)
        throw new Error("أحد أصناف الإرجاع غير صالح");
      const available = Math.max(0, Math.round(Number(items[entry.itemIndex]?.quantity ?? items[entry.itemIndex]?.qty ?? 0)));
      const quantity = Math.round(Number(entry.quantity));
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > available)
        throw new Error("كمية الإرجاع يجب أن تكون أكبر من صفر ولا تتجاوز الكمية المباعة");
      const next = (selected.get(entry.itemIndex) ?? 0) + quantity;
      if (next > available) throw new Error("كمية الإرجاع تتجاوز الكمية المتبقية للصنف");
      selected.set(entry.itemIndex, next);
    }

    let returnedSubtotal = 0;
    const remainingItems: Array<Record<string, unknown>> = [];
    const returnedItems: Array<Record<string, unknown>> = [];
    for (const [itemIndex, quantity] of Array.from(selected.entries())) {
      const item = items[itemIndex];
      const originalQuantity = Math.max(1, Number(item.quantity ?? item.qty ?? 1));
      const lineTotal = Number(item.lineTotal ?? 0);
      const returnedLineTotal = Number((lineTotal * quantity / originalQuantity).toFixed(3));
      returnedSubtotal += returnedLineTotal;
      // المخزون بالوحدة الأساسية: إرجاع كرتون يعيد كل حباته.
      const baseQuantity = Number((Number(item.baseQuantity ?? originalQuantity) * quantity / originalQuantity).toFixed(3));
      returnedItems.push({ itemIndex, productId: item.productId ?? null, name: item.name ?? "صنف", quantity, baseQuantity, lineTotal: returnedLineTotal });
    }
    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      const item = { ...items[itemIndex] };
      const originalQuantity = Math.max(0, Math.round(Number(item.quantity ?? item.qty ?? 0)));
      const returnedQuantity = selected.get(itemIndex) ?? 0;
      const remainingQuantity = originalQuantity - returnedQuantity;
      if (remainingQuantity <= 0) continue;
      if (item.quantity != null) item.quantity = remainingQuantity;
      if (item.qty != null) item.qty = remainingQuantity;
      if (item.baseQuantity != null) item.baseQuantity = Number((Number(item.baseQuantity) * remainingQuantity / Math.max(1, originalQuantity)).toFixed(3));
      if (item.lineTotal != null) item.lineTotal = Number((Number(item.lineTotal ?? 0) * remainingQuantity / Math.max(1, originalQuantity)).toFixed(3));
      remainingItems.push(item);
    }

    const originalSubtotal = Number(sale.subtotal ?? 0);
    const originalTotal = Number(sale.total ?? 0);
    const discountRatio = originalSubtotal > 0 ? Math.min(1, returnedSubtotal / originalSubtotal) : (remainingItems.length ? 0 : 1);
    const returnedDiscount = Number((Number(sale.discount ?? 0) * discountRatio).toFixed(3));
    const taxSettings = await getTaxSettings();
    const taxModes = {
      vat: { enabled: taxSettings.vatEnabled, rate: Number(taxSettings.vatRate), pricesInclusive: taxSettings.vatPricesInclusive },
      excise: { enabled: taxSettings.exciseEnabled, rate: Number(taxSettings.exciseRate), pricesInclusive: taxSettings.excisePricesInclusive },
    };
    const exclusiveTax = Number(Array.from(selected.entries()).reduce((sum, [itemIndex, quantity]) => {
      const item = items[itemIndex];
      if (item.taxType !== "exclusive") return sum;
      const originalQuantity = Math.max(1, Number(item.quantity ?? item.qty ?? 1));
      const amount = Number(item.lineTotal ?? 0) * quantity / originalQuantity;
      const breakdown = calculateClassifiedTax([{ amount, taxCategory: item.taxCategory as "vat" | "excise" | "exempt" | null, taxType: "exclusive" }], taxModes);
      return sum + (item.taxCategory === "excise" ? breakdown.excise.taxAmount : breakdown.vat.taxAmount);
    }, 0).toFixed(3));
    const returnedTotal = Number(Math.min(originalTotal, Math.max(0, returnedSubtotal - returnedDiscount + exclusiveTax)).toFixed(3));
    const remainingSubtotal = Number(Math.max(0, originalSubtotal - returnedSubtotal).toFixed(3));
    const remainingDiscount = Number(Math.max(0, Number(sale.discount ?? 0) - returnedDiscount).toFixed(3));
    const remainingTotal = Number(Math.max(0, originalTotal - returnedTotal).toFixed(3));
    const isFull = remainingItems.length === 0;
    const originalDeferred = Number(sale.deferredAmount ?? 0);
    const remainingDeferred = Number(Math.max(0, originalDeferred - returnedTotal).toFixed(3));
    const remainingDeferredPaid = Number(Math.min(Number(sale.deferredPaidAmount ?? 0), remainingDeferred).toFixed(3));

    for (const { productId: returnedProductId, baseQuantity } of returnedItems) {
      const quantity = Number(baseQuantity);
      const productId = Number(returnedProductId);
      if (!Number.isInteger(productId) || productId <= 0) continue;
      const productRows = await tx.select({ id: storeProducts.id, stockQuantity: storeProducts.stockQuantity }).from(storeProducts).where(eq(storeProducts.id, productId)).limit(1);
      const product = productRows[0];
      if (!product || product.stockQuantity == null) continue;
      const quantityBefore = product.stockQuantity;
      const quantityAfter = Number((quantityBefore + quantity).toFixed(3));
      await tx.update(storeProducts).set({ stockQuantity: quantityAfter }).where(eq(storeProducts.id, productId));
      await tx.insert(inventoryMovements).values({ productId, movementType: "return", quantity, quantityBefore, quantityAfter, referenceType: "pos_sale_return", referenceId: sale.id, note: `إرجاع أصناف فاتورة نقطة البيع ${sale.invoiceNumber}`, performedByAdminId: input.adminId });
    }

    if (sale.customerId && originalDeferred > 0 && returnedTotal > 0) {
      const customerRows = await tx.select().from(customers).where(eq(customers.id, sale.customerId)).limit(1);
      const customer = customerRows[0];
      if (!customer) throw new Error("العميل المرتبط بالفاتورة غير موجود");
      const current = Number(customer.deferredBalance ?? 0);
      const credit = Math.min(current, returnedTotal);
      const balanceAfter = Math.max(0, current - credit);
      await tx.update(customers).set({ deferredBalance: balanceAfter.toFixed(3) }).where(eq(customers.id, sale.customerId));
      await tx.insert(customerAccountEntries).values({ customerId: sale.customerId, posSaleId: sale.id, entryType: "adjustment", debitAmount: "0.000", creditAmount: credit.toFixed(3), balanceAfter: balanceAfter.toFixed(3), note: input.note?.trim() || `إرجاع جزئي لفاتورة نقطة البيع ${sale.invoiceNumber}`, createdByAdminId: input.adminId });
    }

    let paymentLinesJson = sale.paymentLinesJson;
    try {
      const parsed = sale.paymentLinesJson ? JSON.parse(sale.paymentLinesJson) : null;
      if (Array.isArray(parsed) && originalTotal > 0) {
        const factor = remainingTotal / originalTotal;
        paymentLinesJson = JSON.stringify(parsed.map((line: Record<string, unknown>) => ({ ...line, amount: Number((Number(line.amount ?? 0) * factor).toFixed(3)) })));
      }
    } catch { /* keep the original legacy payment lines */ }
    let previousReturnedItems: unknown[] = [];
    try {
      const parsed = sale.returnedItemsJson ? JSON.parse(sale.returnedItemsJson) : [];
      if (Array.isArray(parsed)) previousReturnedItems = parsed;
    } catch { previousReturnedItems = []; }
    /** رقم عملية الإرجاع ضمن الفاتورة: لكل عملية مرتجع مستقل في Smartlife. */
    const batch = Math.max(0, ...previousReturnedItems.map(item => Number((item as { batch?: number }).batch ?? 1))) + 1;
    await tx.update(posSales).set({
      subtotal: remainingSubtotal.toFixed(3),
      discount: remainingDiscount.toFixed(3),
      total: remainingTotal.toFixed(3),
      paidAmount: originalDeferred > 0 ? "0.000" : remainingTotal.toFixed(3),
      deferredAmount: remainingDeferred.toFixed(3),
      deferredPaidAmount: remainingDeferredPaid.toFixed(3),
      paymentLinesJson,
      itemsJson: JSON.stringify(remainingItems),
      returnedItemsJson: JSON.stringify([...previousReturnedItems, ...returnedItems.map(item => ({ ...item, batch, batchTotal: returnedTotal }))]),
      returnStatus: isFull ? "full" : "partial",
      returnedAt: isFull ? new Date() : null,
      returnedByAdminId: input.adminId,
      returnNote: input.note?.trim() || (isFull ? "إرجاع فاتورة" : "إرجاع جزئي للفاتورة"),
    }).where(eq(posSales.id, sale.id));
    return { invoiceNumber: sale.invoiceNumber, total: Number(sale.total), returnedTotal, remainingTotal, partial: !isFull, returnedAt: isFull ? new Date() : null };
  });
}

export async function collectDeferredSalePayment(input: { saleId: number; terminalId: number; amount: string; adminId: number; note?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.transaction(async tx => {
    const rows = await tx.select().from(posSales).where(and(eq(posSales.id, input.saleId), eq(posSales.terminalId, input.terminalId))).limit(1);
    const sale = rows[0];
    if (!sale) throw new Error("فاتورة البيع غير موجودة");
    if (sale.returnedAt) throw new Error("لا يمكن تحصيل فاتورة مرتجعة");
    const original = Number(sale.deferredAmount ?? 0);
    const alreadyPaid = Number(sale.deferredPaidAmount ?? 0);
    const requested = Number(input.amount);
    const outstanding = Math.max(0, original - alreadyPaid);
    if (!Number.isFinite(requested) || requested <= 0) throw new Error("مبلغ التحصيل غير صالح");
    if (outstanding <= 0) throw new Error("تم تحصيل هذه الفاتورة بالكامل");
    const collected = Math.min(requested, outstanding);
    if (!sale.customerId) throw new Error("لا يوجد عميل مرتبط بالفاتورة الآجلة");
    const customerRows = await tx.select().from(customers).where(eq(customers.id, sale.customerId)).limit(1);
    const customer = customerRows[0];
    if (!customer) throw new Error("العميل المرتبط بالفاتورة غير موجود");
    const balanceAfter = Math.max(0, Number(customer.deferredBalance ?? 0) - collected);
    await tx.update(customers).set({ deferredBalance: balanceAfter.toFixed(3) }).where(eq(customers.id, sale.customerId));
    await tx.update(posSales).set({ deferredPaidAmount: (alreadyPaid + collected).toFixed(3) }).where(eq(posSales.id, sale.id));
    await tx.insert(customerAccountEntries).values({
      customerId: sale.customerId,
      posSaleId: sale.id,
      entryType: "payment",
      debitAmount: "0.000",
      creditAmount: collected.toFixed(3),
      balanceAfter: balanceAfter.toFixed(3),
      note: input.note?.trim() || `تحصيل فاتورة نقطة البيع ${sale.invoiceNumber}`,
      createdByAdminId: input.adminId,
    });
    return { collected: collected.toFixed(3), invoiceBalance: (outstanding - collected).toFixed(3), customerBalance: balanceAfter.toFixed(3) };
  });
}

export async function setPosSaleInvoiceDocument(input: {
  saleId: number;
  invoicePdfUrl?: string | null;
  sent?: boolean;
  thermalPrinted?: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const updates: Partial<typeof posSales.$inferInsert> = {};
  if (input.invoicePdfUrl !== undefined)
    updates.invoicePdfUrl = input.invoicePdfUrl;
  if (input.sent) updates.invoiceSentAt = new Date();
  if (input.thermalPrinted) updates.thermalPrintedAt = new Date();
  if (Object.keys(updates).length) {
    await db.update(posSales).set(updates).where(eq(posSales.id, input.saleId));
  }
}

/** يسجل فاتورة آجل ويرفع رصيد العميل في المعاملة نفسها حتى لا تُفقد المديونية. */
export async function createDeferredPosSale(
  data: InsertPosSale & { customerId: number; deferredAmount: string }
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.transaction(async tx => {
    const rows = await tx
      .select()
      .from(customers)
      .where(eq(customers.id, data.customerId))
      .limit(1);
    const customer = rows[0];
    if (!customer || !customer.hasDeferredAccount) {
      throw new Error("لا يملك العميل المحدد حساب آجل مفعّل");
    }
    const result = await tx.insert(posSales).values(data);
    const balanceAfter =
      Number(customer.deferredBalance ?? 0) + Number(data.deferredAmount);
    await tx
      .update(customers)
      .set({
        deferredBalance: sql`${customers.deferredBalance} + ${data.deferredAmount}`,
      })
      .where(eq(customers.id, data.customerId));
    const saleId = Number(result[0].insertId);
    await tx.insert(customerAccountEntries).values({
      customerId: data.customerId,
      posSaleId: saleId,
      entryType: "deferred_sale",
      debitAmount: data.deferredAmount,
      creditAmount: "0.000",
      balanceAfter: balanceAfter.toFixed(3),
      note: `فاتورة نقطة البيع ${data.invoiceNumber}`,
      createdByAdminId: data.cashierAdminId,
    });
    return saleId;
  });
}

/** يسجل تحصيلاً جزئياً أو كاملاً ويخفض رصيد العميل الآجل ضمن معاملة واحدة. */
export async function collectDeferredAccountPayment(input: {
  customerId: number;
  amount: string;
  note?: string;
  adminId: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.transaction(async tx => {
    const rows = await tx
      .select()
      .from(customers)
      .where(eq(customers.id, input.customerId))
      .limit(1);
    const customer = rows[0];
    if (!customer || !customer.hasDeferredAccount)
      throw new Error("الحساب الآجل غير مفعّل لهذا العميل");
    const current = Number(customer.deferredBalance ?? 0);
    const requested = Number(input.amount);
    if (!Number.isFinite(requested) || requested <= 0)
      throw new Error("مبلغ التحصيل غير صالح");
    const collected = Math.min(current, requested);
    if (collected <= 0) throw new Error("لا يوجد رصيد مستحق لتحصيله");
    const balanceAfter = current - collected;
    await tx
      .update(customers)
      .set({ deferredBalance: balanceAfter.toFixed(3) })
      .where(eq(customers.id, input.customerId));
    await tx.insert(customerAccountEntries).values({
      customerId: input.customerId,
      entryType: "payment",
      debitAmount: "0.000",
      creditAmount: collected.toFixed(3),
      balanceAfter: balanceAfter.toFixed(3),
      note: input.note?.trim() || "تحصيل رصيد آجل",
      createdByAdminId: input.adminId,
    });
    return {
      collected: collected.toFixed(3),
      balanceAfter: balanceAfter.toFixed(3),
    };
  });
}

/** يضبط رصيد الحساب الآجل ويُسجل الفرق كتسوية صريحة قابلة للمراجعة. */
export async function adjustDeferredAccountBalance(input: {
  customerId: number;
  targetBalance: string;
  note?: string;
  adminId: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.transaction(async tx => {
    const rows = await tx
      .select()
      .from(customers)
      .where(eq(customers.id, input.customerId))
      .limit(1);
    const customer = rows[0];
    if (!customer || !customer.hasDeferredAccount)
      throw new Error("الحساب الآجل غير مفعّل لهذا العميل");
    const current = Number(customer.deferredBalance ?? 0);
    const target = Number(input.targetBalance);
    if (!Number.isFinite(target) || target < 0)
      throw new Error("الرصيد الجديد غير صالح");
    const difference = target - current;
    await tx
      .update(customers)
      .set({ deferredBalance: target.toFixed(3) })
      .where(eq(customers.id, input.customerId));
    if (difference !== 0) {
      await tx.insert(customerAccountEntries).values({
        customerId: input.customerId,
        entryType: "adjustment",
        debitAmount: difference > 0 ? difference.toFixed(3) : "0.000",
        creditAmount:
          difference < 0 ? Math.abs(difference).toFixed(3) : "0.000",
        balanceAfter: target.toFixed(3),
        note: input.note?.trim() || "تسوية رصيد الحساب الآجل",
        createdByAdminId: input.adminId,
      });
    }
    return {
      balanceAfter: target.toFixed(3),
      difference: difference.toFixed(3),
    };
  });
}

export async function getCustomerAccountStatement(customerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(customerAccountEntries)
    .where(eq(customerAccountEntries.customerId, customerId))
    .orderBy(
      desc(customerAccountEntries.createdAt),
      desc(customerAccountEntries.id)
    );
}

// ==================== ORDERS ====================
export async function getAllOrders() {
  const db = await getDb();
  if (!db) return [];
  // استثناء الطلبات المؤرشفة من القائمة الرئيسية (تبقى متاحة في الأرشيف)
  return db
    .select()
    .from(orders)
    .where(eq(orders.isArchived, false))
    .orderBy(desc(orders.createdAt));
}

export async function getOrderById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  return result[0];
}

/**
 * ينشئ سجل محاولة دفع Tap أو يعيد السجل السابق للمفتاح نفسه.
 * هذه الدالة لا تتصل بالمزود ولا تؤثر في حالة الطلب؛ منع التكرار يتم في قاعدة البيانات.
 */
export async function createOrGetTapPaymentAttempt(input: {
  orderId: number;
  orderNumber: string;
  idempotencyKey: string;
  expectedAmount: string;
  environment: "test" | "live";
}): Promise<PaymentTransaction> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const [existing] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.idempotencyKey, input.idempotencyKey))
    .limit(1);
  if (existing) return existing;

  try {
    const result = await db.insert(paymentTransactions).values({
      provider: "tap",
      environment: input.environment,
      orderId: input.orderId,
      orderNumber: input.orderNumber,
      idempotencyKey: input.idempotencyKey,
      expectedAmount: input.expectedAmount,
      currency: "BHD",
      status: "pending",
    });
    const [created] = await db
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.id, Number(result[0].insertId)))
      .limit(1);
    if (!created) throw new Error("Payment attempt was not created");
    return created;
  } catch (error) {
    // تعالج منافسة الطلبات المتزامنة على المفتاح الفريد من دون كشف تفاصيل قاعدة البيانات.
    const [concurrent] = await db
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (concurrent) return concurrent;
    throw error;
  }
}

export async function getTapPaymentAttempt(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const [result] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.id, id))
    .limit(1);
  return result;
}

/** أحدث محاولة Tap مرتبطة بطلب محدد؛ يستدعيها الخادم فقط بعد تفويض مالك الطلب. */
export async function getLatestTapPaymentAttemptForOrder(orderId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const [result] = await db
    .select()
    .from(paymentTransactions)
    .where(
      and(
        eq(paymentTransactions.orderId, orderId),
        eq(paymentTransactions.provider, "tap")
      )
    )
    .orderBy(desc(paymentTransactions.createdAt))
    .limit(1);
  return result;
}

export async function getTapPaymentAttemptByProviderChargeId(
  providerChargeId: string
) {
  const db = await getDb();
  if (!db) return undefined;
  const [result] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.providerChargeId, providerChargeId))
    .limit(1);
  return result;
}

/**
 * يحفظ نتيجة إشعار Tap الموثّق مرة واحدة. لا يعدّل حالة الطلب التشغيلي؛
 * تبقى سياسة اعتماد الطلب مستقلة إلى أن يقررها العمل صراحةً.
 */
export async function finalizeVerifiedTapPaymentWebhook(input: {
  id: number;
  providerChargeId: string;
  webhookEventId: string;
  status: "captured" | "failed" | "cancelled" | "expired";
  failureCode?: string | null;
  failureMessage?: string | null;
}): Promise<{ transaction: PaymentTransaction; duplicate: boolean }> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const before = await getTapPaymentAttempt(input.id);
  if (!before || before.providerChargeId !== input.providerChargeId)
    throw new Error("Payment attempt not found");
  if (before.webhookEventId) {
    if (
      before.webhookEventId === input.webhookEventId &&
      before.webhookVerified
    )
      return { transaction: before, duplicate: true };
    throw new Error("Payment attempt already has a webhook event");
  }
  const updateResult = await db
    .update(paymentTransactions)
    .set({
      status: input.status,
      webhookEventId: input.webhookEventId,
      webhookVerified: true,
      webhookReceivedAt: new Date(),
      failureCode:
        input.status === "captured"
          ? null
          : (input.failureCode ?? "tap_failed"),
      failureMessage:
        input.status === "captured"
          ? null
          : (input.failureMessage ?? "لم تكتمل عملية الدفع لدى Tap."),
    })
    .where(
      and(
        eq(paymentTransactions.id, input.id),
        eq(paymentTransactions.providerChargeId, input.providerChargeId),
        isNull(paymentTransactions.webhookEventId)
      )
    );
  const after = await getTapPaymentAttempt(input.id);
  if (
    !after ||
    !after.webhookVerified ||
    after.webhookEventId !== input.webhookEventId
  ) {
    throw new Error("Payment webhook state could not be persisted");
  }
  const affectedRows = Number(
    (updateResult as unknown as Array<{ affectedRows?: number }>)[0]
      ?.affectedRows ?? 0
  );
  if (affectedRows === 0) return { transaction: after, duplicate: true };
  return { transaction: after, duplicate: false };
}

/** يربط محاولة الدفع بالـ Charge ورابط Tap مرة واحدة فقط، تفادياً لسباق الطلبات المتزامنة. */
export async function recordTapHostedCheckout(input: {
  id: number;
  providerChargeId: string;
  redirectUrl: string;
  providerReference: string | null;
}): Promise<PaymentTransaction> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await getTapPaymentAttempt(input.id);
  if (!existing) throw new Error("Payment attempt not found");
  if (existing.providerChargeId) {
    if (
      existing.providerChargeId === input.providerChargeId &&
      existing.redirectUrl
    )
      return existing;
    throw new Error("Payment attempt already has a different charge");
  }
  await db
    .update(paymentTransactions)
    .set({
      providerChargeId: input.providerChargeId,
      redirectUrl: input.redirectUrl,
      providerReference: input.providerReference,
      status: "initiated",
      failureCode: null,
      failureMessage: null,
    })
    .where(
      and(
        eq(paymentTransactions.id, input.id),
        isNull(paymentTransactions.providerChargeId)
      )
    );
  const updated = await getTapPaymentAttempt(input.id);
  if (
    !updated ||
    updated.providerChargeId !== input.providerChargeId ||
    !updated.redirectUrl
  ) {
    throw new Error("Payment attempt could not be linked to charge");
  }
  return updated;
}

/** يسجل حالة فشل مختصرة فقط؛ لا يخزن النص الخام لاستجابة مزود الدفع. */
export async function recordTapPaymentAttemptFailure(input: {
  id: number;
  reason: string;
  terminal: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(paymentTransactions)
    .set({
      status: input.terminal ? "failed" : "pending",
      failureCode: input.reason.slice(0, 100),
      failureMessage: input.terminal
        ? "تعذر إنشاء جلسة دفع Tap."
        : "تعذر الاتصال ببوابة Tap؛ يمكن المحاولة لاحقاً.",
    })
    .where(
      and(
        eq(paymentTransactions.id, input.id),
        isNull(paymentTransactions.providerChargeId)
      )
    );
}

export async function getOrdersByCustomer(customerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(orders)
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(orders.createdAt));
}

/**
 * هل استفاد العميل اليوم من التسعير الترويجي (عرض/شرائح) لصنف معيّن؟
 * تُفحص طلبات المتجر غير الملغاة المنشأة منذ بداية اليوم، ويُعد العميل مستفيداً
 * إذا تضمن أي طلب الصنفَ نفسه بسطر lineTotal أقل من (الكمية × السعر الأساسي)
 * أو بسعر وحدة مخفّض (salePrice).
 */
export async function getCustomerStoreOrdersToday(customerId: number) {
  const db = await getDb();
  if (!db) return [];
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  return db
    .select({ id: orders.id, storeItems: orders.storeItems })
    .from(orders)
    .where(
      and(
        eq(orders.customerId, customerId),
        gte(orders.createdAt, startOfDay),
        ne(orders.status, "cancelled"),
        isNotNull(orders.storeItems)
      )
    );
}

// سجل طلبات عميل مفصل مع اسم المندوب (للإدارة)

/** تسجيل استفادة عميل من عرض/شرائح في سجل الاستفادة */
export async function logSaleUsage(
  rows: {
    customerId: number;
    productId: number;
    productName: string;
    orderId: number;
    orderNumber: string;
    qty: number;
    basePrice: string;
    lineTotal: string;
    savedAmount: string;
    promoType: "sale" | "tiers";
  }[]
) {
  if (rows.length === 0) return;
  const db = await getDb();
  if (!db) return;
  await db.insert(saleUsageLog).values(rows);
}

/** جلب سجل استفادة العملاء من العروض مع اسم العميل — مع ترقيم صفحات وفلترة اختيارية */
export async function getSaleUsageLog(opts: {
  page: number;
  pageSize: number;
  customerId?: number;
  productId?: number;
  from?: Date;
  to?: Date;
}) {
  const db = await getDb();
  if (!db) return { rows: [], total: 0 };
  const conds = [] as ReturnType<typeof eq>[];
  if (opts.customerId != null)
    conds.push(eq(saleUsageLog.customerId, opts.customerId));
  if (opts.productId != null)
    conds.push(eq(saleUsageLog.productId, opts.productId));
  if (opts.from) conds.push(gte(saleUsageLog.createdAt, opts.from));
  if (opts.to) conds.push(lte(saleUsageLog.createdAt, opts.to));
  const where = conds.length > 0 ? and(...conds) : undefined;
  const [rows, totalRes] = await Promise.all([
    db
      .select({
        id: saleUsageLog.id,
        customerId: saleUsageLog.customerId,
        customerName: customers.name,
        customerPhone: customers.phone,
        productId: saleUsageLog.productId,
        productName: saleUsageLog.productName,
        orderId: saleUsageLog.orderId,
        orderNumber: saleUsageLog.orderNumber,
        qty: saleUsageLog.qty,
        basePrice: saleUsageLog.basePrice,
        lineTotal: saleUsageLog.lineTotal,
        savedAmount: saleUsageLog.savedAmount,
        promoType: saleUsageLog.promoType,
        createdAt: saleUsageLog.createdAt,
      })
      .from(saleUsageLog)
      .leftJoin(customers, eq(saleUsageLog.customerId, customers.id))
      .where(where)
      .orderBy(desc(saleUsageLog.createdAt))
      .limit(opts.pageSize)
      .offset((opts.page - 1) * opts.pageSize),
    db
      .select({ n: sql<number>`count(*)` })
      .from(saleUsageLog)
      .where(where),
  ]);
  return { rows, total: Number(totalRes[0]?.n ?? 0) };
}
export async function getOrdersByCustomerDetailed(customerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      products: orders.products,
      deliveryAddress: orders.deliveryAddress,
      status: orders.status,
      fulfillmentType: orders.fulfillmentType,
      invoiceNumber: orders.invoiceNumber,
      paymentMethod: orders.paymentMethod,
      invoicePdfUrl: orders.invoicePdfUrl,
      notes: orders.notes,
      createdAt: orders.createdAt,
      acceptedAt: orders.acceptedAt,
      pickedUpAt: orders.pickedUpAt,
      deliveredAt: orders.deliveredAt,
      driverName: drivers.name,
    })
    .from(orders)
    .leftJoin(drivers, eq(orders.driverId, drivers.id))
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(orders.createdAt));
}

export async function getActiveOrderByCustomer(customerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.customerId, customerId),
        or(
          eq(orders.status, "new"),
          eq(orders.status, "accepted"),
          eq(orders.status, "in_delivery")
        )
      )
    )
    .orderBy(desc(orders.createdAt))
    .limit(1);
  return result[0];
}

// أرشيف الطلبات للإدارة: تصفية بنطاق التاريخ والمندوب والحالة ونوع الاستلام
export async function getOrdersArchive(filters: {
  from?: Date;
  to?: Date;
  driverId?: number;
  status?: string;
  fulfillmentType?: string;
}) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [] as ReturnType<typeof eq>[];
  if (filters.from) conditions.push(gte(orders.createdAt, filters.from) as any);
  if (filters.to) conditions.push(lte(orders.createdAt, filters.to) as any);
  if (filters.driverId) conditions.push(eq(orders.driverId, filters.driverId));
  if (filters.status) conditions.push(eq(orders.status, filters.status as any));
  if (filters.fulfillmentType)
    conditions.push(eq(orders.fulfillmentType, filters.fulfillmentType as any));
  const base = db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      products: orders.products,
      deliveryAddress: orders.deliveryAddress,
      status: orders.status,
      fulfillmentType: orders.fulfillmentType,
      invoiceNumber: orders.invoiceNumber,
      paymentMethod: orders.paymentMethod,
      notes: orders.notes,
      createdAt: orders.createdAt,
      acceptedAt: orders.acceptedAt,
      deliveredAt: orders.deliveredAt,
      driverId: orders.driverId,
      driverName: drivers.name,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(orders)
    .leftJoin(drivers, eq(orders.driverId, drivers.id))
    .leftJoin(customers, eq(orders.customerId, customers.id));
  const query = conditions.length > 0 ? base.where(and(...conditions)) : base;
  return query.orderBy(desc(orders.createdAt));
}

// الطلبات المتاحة للمندوبين (جديدة وغير مسندة)
export async function getAvailableOrders() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.status, "new"),
        isNull(orders.driverId),
        ne(orders.approvalStatus, "pending"),
        ne(orders.approvalStatus, "rejected")
      )
    )
    .orderBy(desc(orders.createdAt));
}

// طلب المندوب الحالي
export async function getActiveOrderByDriver(driverId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.driverId, driverId),
        or(eq(orders.status, "accepted"), eq(orders.status, "in_delivery"))
      )
    )
    .limit(1);
  return result[0];
}

// جميع الطلبات النشطة للمندوب (يدعم تعدد الطلبات المتزامنة حتى الحد الأقصى)
export async function getActiveOrdersByDriver(driverId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.driverId, driverId),
        or(eq(orders.status, "accepted"), eq(orders.status, "in_delivery"))
      )
    )
    .orderBy(desc(orders.createdAt));
}

export async function getOrdersByDriver(driverId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(orders)
    .where(eq(orders.driverId, driverId))
    .orderBy(desc(orders.createdAt));
}

export async function createOrder(data: InsertOrder) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(orders).values(data);
  return result[0].insertId;
}

export async function updateOrderStatus(
  id: number,
  status: Order["status"],
  extra?: Partial<InsertOrder>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const updateData: Partial<InsertOrder> = { status, ...extra };
  if (status === "accepted") updateData.acceptedAt = new Date();
  if (status === "in_delivery") updateData.pickedUpAt = new Date();
  if (status === "delivered") updateData.deliveredAt = new Date();
  // تسجيل موقع المندوب الفعلي لحظة استلام الطلب أو تسليمه (لعرضه على مسار الخريطة)
  if (status === "in_delivery" || status === "delivered") {
    try {
      const [order] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);
      if (order?.driverId) {
        const [driver] = await db
          .select()
          .from(drivers)
          .where(eq(drivers.id, order.driverId))
          .limit(1);
        if (driver?.currentLat && driver?.currentLng) {
          if (status === "in_delivery") {
            updateData.pickupEventLat = driver.currentLat;
            updateData.pickupEventLng = driver.currentLng;
          } else {
            updateData.deliveryEventLat = driver.currentLat;
            updateData.deliveryEventLng = driver.currentLng;
          }
        }
      }
    } catch {
      // لا نمنع تحديث الحالة إذا فشل تسجيل الموقع
    }
  }
  await db.update(orders).set(updateData).where(eq(orders.id, id));
}

export async function assignDriverToOrder(orderId: number, driverId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db
    .update(orders)
    .set({ driverId, status: "accepted", acceptedAt: new Date() })
    .where(and(eq(orders.id, orderId), isNull(orders.driverId)));
  return result.affectedRows > 0;
}

// إعادة إسناد طلب نشط (مقبول/قيد التوصيل) إلى مندوب آخر من الإدارة
export async function reassignOrderToDriver(
  orderId: number,
  newDriverId: number
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(orders)
    .set({ driverId: newDriverId, status: "accepted", acceptedAt: new Date() })
    .where(eq(orders.id, orderId));
}

// تسجيل عملية تحويل في سجل التحويلات
export async function logOrderReassignment(data: {
  orderId: number;
  fromDriverId: number | null;
  toDriverId: number;
  reassignedBy?: string | null;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(orderReassignments).values({
    orderId: data.orderId,
    fromDriverId: data.fromDriverId,
    toDriverId: data.toDriverId,
    reassignedBy: data.reassignedBy ?? null,
  });
}

// جلب سجل تحويلات طلب معيّن مع أسماء المناديب
export async function getOrderReassignments(orderId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(orderReassignments)
    .where(eq(orderReassignments.orderId, orderId))
    .orderBy(desc(orderReassignments.createdAt), desc(orderReassignments.id));
  if (rows.length === 0) return [];
  const driverIds = Array.from(
    new Set(
      rows
        .flatMap(r => [r.fromDriverId, r.toDriverId])
        .filter((v): v is number => v !== null)
    )
  );
  const driverRows = driverIds.length
    ? await db
        .select({ id: drivers.id, name: drivers.name })
        .from(drivers)
        .where(inArray(drivers.id, driverIds))
    : [];
  const nameMap = new Map(driverRows.map(d => [d.id, d.name]));
  return rows.map(r => ({
    id: r.id,
    orderId: r.orderId,
    fromDriverId: r.fromDriverId,
    toDriverId: r.toDriverId,
    fromDriverName: r.fromDriverId
      ? (nameMap.get(r.fromDriverId) ?? null)
      : null,
    toDriverName: nameMap.get(r.toDriverId) ?? null,
    reassignedBy: r.reassignedBy,
    createdAt: r.createdAt,
  }));
}

// الطلبات المقبولة المتأخرة: مضى عليها أكثر من delayMinutes دون بدء التوصيل
export async function getDelayedAcceptedOrders(delayMinutes = 15) {
  const db = await getDb();
  if (!db) return [];
  const threshold = new Date(Date.now() - delayMinutes * 60 * 1000);
  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      driverId: orders.driverId,
      acceptedAt: orders.acceptedAt,
      customerId: orders.customerId,
    })
    .from(orders)
    .where(
      and(eq(orders.status, "accepted"), lte(orders.acceptedAt, threshold))
    )
    .orderBy(orders.acceptedAt);
  if (rows.length === 0) return [];
  const driverIds = Array.from(
    new Set(rows.map(r => r.driverId).filter((v): v is number => v !== null))
  );
  const driverRows = driverIds.length
    ? await db
        .select({ id: drivers.id, name: drivers.name })
        .from(drivers)
        .where(inArray(drivers.id, driverIds))
    : [];
  const nameMap = new Map(driverRows.map(d => [d.id, d.name]));
  return rows.map(r => ({
    ...r,
    driverName: r.driverId ? (nameMap.get(r.driverId) ?? null) : null,
    delayMinutes: r.acceptedAt
      ? Math.floor((Date.now() - r.acceptedAt.getTime()) / 60000)
      : null,
  }));
}

// ==================== NOTIFICATIONS ====================
export async function createNotification(data: InsertNotification) {
  const db = await getDb();
  if (!db) return;
  await db.insert(notifications).values(data);
}

export async function getNotificationsForAdmin(limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.targetType, "admin"))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function markNotificationRead(id: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(eq(notifications.id, id));
}

export async function recordSmartAlert(input: { alertKey: string; title: string; description: string }) {
  const db = await getDb();
  if (!db) return null;
  const existing = await db.select().from(smartAlertHistory).where(eq(smartAlertHistory.alertKey, input.alertKey)).limit(1);
  if (existing[0]) {
    if (existing[0].status === "resolved" || existing[0].status === "dismissed") {
      await db.update(smartAlertHistory).set({ title: input.title, description: input.description, status: "active", detectedAt: new Date(), actionAt: null, resolvedAt: null, actionType: null }).where(eq(smartAlertHistory.alertKey, input.alertKey));
    }
    return existing[0];
  }
  await db.insert(smartAlertHistory).values(input);
  const created = await db.select().from(smartAlertHistory).where(eq(smartAlertHistory.alertKey, input.alertKey)).limit(1);
  return created[0] ?? null;
}

export async function updateSmartAlertStatus(alertKey: string, status: "in_progress" | "resolved" | "dismissed", actionType?: string) {
  const db = await getDb();
  if (!db) return;
  const now = new Date();
  await db.update(smartAlertHistory).set({ status, actionAt: now, resolvedAt: status === "resolved" || status === "dismissed" ? now : null, actionType: actionType ?? null }).where(eq(smartAlertHistory.alertKey, alertKey));
}

export async function getSmartAlertHistory(limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(smartAlertHistory).orderBy(desc(smartAlertHistory.updatedAt)).limit(limit);
}

// إشعارات مندوب محدد (أحدث أولاً)
export async function getNotificationsForDriver(driverId: number, limit = 30) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.targetType, "driver"),
        eq(notifications.targetId, driverId)
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

// تسجيل قراءة إشعار مندوب (يتحقق من ملكية الإشعار للمندوب)
export async function markDriverNotificationRead(id: number, driverId: number) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.id, id),
        eq(notifications.targetType, "driver"),
        eq(notifications.targetId, driverId)
      )
    )
    .limit(1);
  if (rows.length === 0) return false;
  if (!rows[0].isRead) {
    await db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(eq(notifications.id, id));
  }
  return true;
}

// إشعارات عميل محدد (أحدث أولاً)
export async function getNotificationsForCustomer(customerId: number, limit = 30) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(notifications)
    .where(and(eq(notifications.targetType, "customer"), eq(notifications.targetId, customerId)))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

// تسجيل قراءة إشعار عميل مع التحقق من الملكية
export async function markCustomerNotificationRead(id: number, customerId: number) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.id, id), eq(notifications.targetType, "customer"), eq(notifications.targetId, customerId)))
    .limit(1);
  if (rows.length === 0) return false;
  await db.update(notifications).set({ isRead: true, readAt: new Date() }).where(eq(notifications.id, id));
  return true;
}

// التعليمات المرسلة للمناديب (للإدارة/المشرف) مع حالة القراءة — تُحدد بعناوين التعليمات
export async function getInstructionNotifications(limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.targetType, "driver"),
        like(notifications.title, "تعليمات%")
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

// تسجيل رد المندوب على إشعار تعليمات (يتحقق من ملكية الإشعار للمندوب)
export async function saveDriverNotificationReply(
  id: number,
  driverId: number,
  reply: string
) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.id, id),
        eq(notifications.targetType, "driver"),
        eq(notifications.targetId, driverId)
      )
    )
    .limit(1);
  if (rows.length === 0) return false;
  await db
    .update(notifications)
    .set({
      reply,
      repliedAt: new Date(),
      // الرد يعني القراءة ضمنياً
      isRead: true,
      readAt: rows[0].readAt ?? new Date(),
    })
    .where(eq(notifications.id, id));
  return true;
}

// حذف إشعار (يُستخدم للتنظيف في الاختبارات وأدوات الإدارة)
export async function deleteNotificationById(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(notifications).where(eq(notifications.id, id));
}

// ==================== CONVERSATION MESSAGES (محادثة الإدارة/المشرف ↔ المندوب) ====================
// إرسال رسالة محادثة
export async function createConversationMessage(data: {
  driverId: number;
  senderType: "admin" | "supervisor" | "driver";
  senderId?: number | null;
  senderName?: string | null;
  body: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(conversationMessages).values({
    driverId: data.driverId,
    senderType: data.senderType,
    senderId: data.senderId ?? null,
    senderName: data.senderName ?? null,
    body: data.body,
  });
  return (result as unknown as [{ insertId: number }])[0].insertId;
}

// جلب محادثة مندوب محدد (الأقدم أولاً لعرضها كفقاعات)
export async function getConversationMessages(driverId: number, limit = 100) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(conversationMessages)
    .where(eq(conversationMessages.driverId, driverId))
    .orderBy(
      desc(conversationMessages.createdAt),
      desc(conversationMessages.id)
    )
    .limit(limit);
  return rows.reverse();
}

// تعليم رسائل الطرف الآخر كمقروءة
// reader = "driver" يقرأ رسائل admin/supervisor، وreader = "staff" يقرأ رسائل المندوب
export async function markConversationRead(
  driverId: number,
  reader: "driver" | "staff"
) {
  const db = await getDb();
  if (!db) return;
  const senderCond =
    reader === "driver"
      ? inArray(conversationMessages.senderType, ["admin", "supervisor"])
      : eq(conversationMessages.senderType, "driver");
  await db
    .update(conversationMessages)
    .set({ isRead: true, readAt: new Date() })
    .where(
      and(
        eq(conversationMessages.driverId, driverId),
        senderCond,
        eq(conversationMessages.isRead, false)
      )
    );
}

// عدد الرسائل غير المقروءة لمندوب (رسائل الإدارة/المشرف الموجهة له)
export async function countUnreadForDriver(driverId: number) {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ c: sql<number>`count(*)` })
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.driverId, driverId),
        inArray(conversationMessages.senderType, ["admin", "supervisor"]),
        eq(conversationMessages.isRead, false)
      )
    );
  return Number(rows[0]?.c ?? 0);
}

// ملخص المحادثات لكل المناديب (للوحة الإدارة/المشرف): آخر رسالة + عدد غير المقروء من المندوب
export async function getConversationSummaries() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      driverId: conversationMessages.driverId,
      lastMessageAt: sql<Date>`max(${conversationMessages.createdAt})`,
      unreadFromDriver: sql<number>`sum(case when ${conversationMessages.senderType} = 'driver' and ${conversationMessages.isRead} = false then 1 else 0 end)`,
      total: sql<number>`count(*)`,
    })
    .from(conversationMessages)
    .groupBy(conversationMessages.driverId);
  return rows.map(r => ({
    driverId: r.driverId,
    lastMessageAt: r.lastMessageAt,
    unreadFromDriver: Number(r.unreadFromDriver ?? 0),
    total: Number(r.total ?? 0),
  }));
}

// حذف رسائل محادثة مندوب (للتنظيف في الاختبارات)
export async function deleteConversationForDriver(driverId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .delete(conversationMessages)
    .where(eq(conversationMessages.driverId, driverId));
}

// ==================== SESSIONS (Driver/Customer JWT) ====================
export async function createSession(
  token: string,
  userType: "driver" | "customer" | "admin",
  userId: number
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  await db.insert(sessions).values({ token, userType, userId, expiresAt });
}

export async function getSession(token: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(sessions)
    .where(eq(sessions.token, token))
    .limit(1);
  return result[0];
}

export async function deleteSession(token: string) {
  const db = await getDb();
  if (!db) return;
  await db.delete(sessions).where(eq(sessions.token, token));
}

// ==================== STATS ====================
export async function getOrderStats() {
  const db = await getDb();
  if (!db)
    return {
      total: 0,
      new: 0,
      accepted: 0,
      in_delivery: 0,
      delivered: 0,
      cancelled: 0,
    };
  const allOrders = await db.select().from(orders);
  return {
    total: allOrders.length,
    new: allOrders.filter(o => o.status === "new").length,
    accepted: allOrders.filter(o => o.status === "accepted").length,
    in_delivery: allOrders.filter(o => o.status === "in_delivery").length,
    delivered: allOrders.filter(o => o.status === "delivered").length,
    cancelled: allOrders.filter(o => o.status === "cancelled").length,
  };
}

// إحصائيات اليوم: الطلبات المنشأة اليوم، المسلّمة اليوم، الملغاة اليوم
export async function getTodayOrderStats() {
  const db = await getDb();
  if (!db)
    return { newToday: 0, deliveredToday: 0, cancelledToday: 0, totalToday: 0 };
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayOrders = await db
    .select()
    .from(orders)
    .where(gte(orders.createdAt, startOfDay));
  // المسلّمة اليوم تُحسب حسب وقت التسليم وليس وقت الإنشاء
  const deliveredToday = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(eq(orders.status, "delivered"), gte(orders.deliveredAt, startOfDay))
    );
  return {
    newToday: todayOrders.filter(o => o.status === "new").length,
    deliveredToday: deliveredToday.length,
    cancelledToday: todayOrders.filter(o => o.status === "cancelled").length,
    totalToday: todayOrders.length,
  };
}

/**
 * ملخص طلبات المتجر الجديدة (سلة أصناف من المتجر الإلكتروني).
 * يعتمد على وجود `storeItems` لتمييز طلب المتجر عن طلب التوصيل العادي،
 * ويحسب المعلّق منها بانتظار الموافقة الإدارية وقيمتها المالية.
 */
export async function getStoreOrdersSummary() {
  const db = await getDb();
  const empty = {
    newCount: 0,
    pendingApprovalCount: 0,
    todayCount: 0,
    newRevenue: 0,
    itemsCount: 0,
    pickupCount: 0,
    deliveryCount: 0,
    recent: [] as {
      id: number;
      orderNumber: string;
      customerName: string | null;
      grandTotal: number;
      itemsCount: number;
      approvalStatus: string;
      deliveryOption: string | null;
      createdAt: Date;
    }[],
  };
  if (!db) return empty;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  // كل طلبات المتجر غير المؤرشفة وغير الملغاة، مع اسم العميل
  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      storeItems: orders.storeItems,
      status: orders.status,
      approvalStatus: orders.approvalStatus,
      deliveryOption: orders.deliveryOption,
      fulfillmentType: orders.fulfillmentType,
      grandTotal: orders.grandTotal,
      subtotal: orders.subtotal,
      createdAt: orders.createdAt,
      customerName: customers.name,
    })
    .from(orders)
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .where(and(isNotNull(orders.storeItems), eq(orders.isArchived, false)))
    .orderBy(desc(orders.createdAt))
    .limit(300);

  const countItems = (raw: string | null): number => {
    if (!raw) return 0;
    try {
      const parsed = JSON.parse(raw) as { qty?: number }[];
      if (!Array.isArray(parsed)) return 0;
      return parsed.reduce((sum, it) => sum + (Number(it?.qty) || 0), 0);
    } catch {
      return 0;
    }
  };

  const summary = { ...empty, recent: [] as typeof empty.recent };
  for (const r of rows) {
    const itemsCount = countItems(r.storeItems);
    const amount = Number(r.grandTotal ?? r.subtotal ?? 0) || 0;
    if (r.createdAt && new Date(r.createdAt) >= startOfDay)
      summary.todayCount += 1;
    if (r.approvalStatus === "pending") summary.pendingApprovalCount += 1;
    if (r.status !== "new") continue;
    summary.newCount += 1;
    summary.newRevenue += amount;
    summary.itemsCount += itemsCount;
    if (r.fulfillmentType === "pickup" || r.deliveryOption === "pickup")
      summary.pickupCount += 1;
    else summary.deliveryCount += 1;
    if (summary.recent.length < 6) {
      summary.recent.push({
        id: r.id,
        orderNumber: r.orderNumber,
        customerName: r.customerName ?? null,
        grandTotal: amount,
        itemsCount,
        approvalStatus: r.approvalStatus,
        deliveryOption: r.deliveryOption ?? null,
        createdAt: r.createdAt,
      });
    }
  }
  summary.newRevenue = Math.round(summary.newRevenue * 1000) / 1000;
  return summary;
}

// تقرير طرق الدفع: تجميع الطلبات المسلّمة حسب الشهر وطريقة الدفع
export async function getPaymentReport() {
  const db = await getDb();
  if (!db)
    return [] as {
      month: string;
      deferred: number;
      card: number;
      benefit: number;
      cash: number;
      unspecified: number;
      total: number;
    }[];
  const delivered = await db
    .select()
    .from(orders)
    .where(eq(orders.status, "delivered"))
    .orderBy(desc(orders.deliveredAt));
  const map = new Map<
    string,
    {
      deferred: number;
      card: number;
      benefit: number;
      cash: number;
      unspecified: number;
      total: number;
    }
  >();
  for (const o of delivered) {
    const date = o.deliveredAt ?? o.createdAt;
    if (!date) continue;
    const d = new Date(date);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const entry = map.get(month) ?? {
      deferred: 0,
      card: 0,
      benefit: 0,
      cash: 0,
      unspecified: 0,
      total: 0,
    };
    const method = o.paymentMethod as
      | "deferred"
      | "card"
      | "benefit"
      | "cash"
      | null;
    if (method === "deferred") entry.deferred += 1;
    else if (method === "card") entry.card += 1;
    else if (method === "benefit") entry.benefit += 1;
    else if (method === "cash") entry.cash += 1;
    else entry.unspecified += 1;
    entry.total += 1;
    map.set(month, entry);
  }
  return Array.from(map.entries())
    .map(([month, counts]) => ({ month, ...counts }))
    .sort((a, b) => (a.month < b.month ? 1 : -1));
}

// تقرير نوع الاستلام: تجميع الطلبات (غير الملغاة) حسب الشهر ونوع الاستلام
export async function getFulfillmentReport() {
  const db = await getDb();
  if (!db)
    return [] as {
      month: string;
      delivery: number;
      pickup: number;
      total: number;
    }[];
  const all = await db.select().from(orders).orderBy(desc(orders.createdAt));
  const map = new Map<
    string,
    { delivery: number; pickup: number; total: number }
  >();
  for (const o of all) {
    if (o.status === "cancelled") continue;
    const d = new Date(o.createdAt);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const entry = map.get(month) ?? { delivery: 0, pickup: 0, total: 0 };
    if (o.fulfillmentType === "pickup") entry.pickup += 1;
    else entry.delivery += 1;
    entry.total += 1;
    map.set(month, entry);
  }
  return Array.from(map.entries())
    .map(([month, counts]) => ({ month, ...counts }))
    .sort((a, b) => (a.month < b.month ? 1 : -1));
}

// ==================== APP SETTINGS ====================
export async function getStockLevels(productIds: number[]) {
  const db = await getDb();
  if (!db) return [];
  return db.select({ id: storeProducts.id, stockQuantity: storeProducts.stockQuantity }).from(storeProducts).where(inArray(storeProducts.id, productIds));
}

export async function getAppSetting(key: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.settingKey, key))
    .limit(1);
  return rows[0]?.settingValue ?? null;
}

export async function setAppSetting(key: string, value: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .insert(appSettings)
    .values({ settingKey: key, settingValue: value })
    .onDuplicateKeyUpdate({ set: { settingValue: value } });
}

const AUTO_PURCHASE_ORDERS_SETTING_KEY = "auto_purchase_orders_enabled";

/** الإعداد مفعّل افتراضياً حتى لا يتغير سلوك المتجر الحالي بعد التحديث. */
export function parseAutoPurchaseOrdersEnabled(raw: string | null | undefined) {
  if (raw == null || raw.trim() === "") return true;
  return !["0", "false", "off", "disabled", "no"].includes(raw.trim().toLowerCase());
}

export async function getAutoPurchaseOrdersEnabled() {
  return parseAutoPurchaseOrdersEnabled(await getAppSetting(AUTO_PURCHASE_ORDERS_SETTING_KEY));
}

export async function setAutoPurchaseOrdersEnabled(enabled: boolean) {
  await setAppSetting(AUTO_PURCHASE_ORDERS_SETTING_KEY, enabled ? "true" : "false");
  return enabled;
}

// ==================== TAX CONTROL PLANE ====================
const DEFAULT_TAX_SETTINGS = {
  id: 0,
  legalName: null,
  taxRegistrationNumber: null,
  currency: "BHD",
  vatEnabled: false,
  vatRate: "10.000",
  vatPricesInclusive: true,
  vatFilingFrequency: "quarterly" as const,
  exciseEnabled: false,
  exciseRate: "0.000",
  excisePricesInclusive: true,
  updatedByAdminId: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

export async function getTaxSettings() {
  const db = await getDb();
  if (!db) return DEFAULT_TAX_SETTINGS;
  const [row] = await db.select().from(taxSettings).limit(1);
  return row ?? DEFAULT_TAX_SETTINGS;
}

export async function saveTaxSettings(input: {
  legalName?: string | null;
  taxRegistrationNumber?: string | null;
  currency?: string;
  vatEnabled: boolean;
  vatRate: number;
  vatPricesInclusive: boolean;
  vatFilingFrequency: "monthly" | "quarterly" | "yearly";
  exciseEnabled: boolean;
  exciseRate: number;
  excisePricesInclusive: boolean;
  updatedByAdminId?: number | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const values = {
    legalName: input.legalName?.trim() || null,
    taxRegistrationNumber: input.taxRegistrationNumber?.trim() || null,
    currency: (input.currency?.trim().toUpperCase() || "BHD").slice(0, 3),
    vatEnabled: input.vatEnabled,
    vatRate: normalizeTaxRate(input.vatRate).toFixed(3),
    vatPricesInclusive: input.vatPricesInclusive,
    vatFilingFrequency: input.vatFilingFrequency,
    exciseEnabled: input.exciseEnabled,
    exciseRate: normalizeTaxRate(input.exciseRate).toFixed(3),
    excisePricesInclusive: input.excisePricesInclusive,
    updatedByAdminId: input.updatedByAdminId ?? null,
  };
  const [existing] = await db
    .select({ id: taxSettings.id })
    .from(taxSettings)
    .limit(1);
  if (existing) {
    await db
      .update(taxSettings)
      .set(values)
      .where(eq(taxSettings.id, existing.id));
    return existing.id;
  }
  const result = await db.insert(taxSettings).values(values);
  return Number(result[0].insertId);
}

function parseTaxDate(value: Date | string) {
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime()))
    throw new Error("نطاق التاريخ الضريبي غير صالح");
  return parsed;
}

export async function getTaxReport(input: { from: Date; to: Date }) {
  const db = await getDb();
  const settings = await getTaxSettings();
  const from = parseTaxDate(input.from);
  const to = parseTaxDate(input.to);
  if (!db) return buildEmptyTaxReport(settings, from, to);

  const [
    posRows,
    orderRows,
    purchaseRows,
    purchaseItemRows,
    productRows,
    paymentRows,
    declarationRows,
  ] = await Promise.all([
    db
      .select({
        id: posSales.id,
        orderId: posSales.orderId,
        total: posSales.total,
        itemsJson: posSales.itemsJson,
        createdAt: posSales.createdAt,
      })
      .from(posSales)
      .where(and(isNull(posSales.returnedAt), gte(posSales.createdAt, from), lte(posSales.createdAt, to))),
    db
      .select({
        id: orders.id,
        grandTotal: orders.grandTotal,
        subtotal: orders.subtotal,
        createdAt: orders.createdAt,
        storeItems: orders.storeItems,
        status: orders.status,
      })
      .from(orders)
      .where(
        and(
          isNotNull(orders.storeItems),
          ne(orders.status, "cancelled"),
          gte(orders.createdAt, from),
          lte(orders.createdAt, to)
        )
      ),
    db
      .select({
        id: purchaseOrders.id,
        reference: purchaseOrders.reference,
        status: purchaseOrders.status,
        createdAt: purchaseOrders.createdAt,
        receivedAt: purchaseOrders.receivedAt,
        supplierName: purchaseOrders.supplierName,
      })
      .from(purchaseOrders)
      .where(
        and(
          eq(purchaseOrders.status, "received"),
          gte(purchaseOrders.createdAt, from),
          lte(purchaseOrders.createdAt, to)
        )
      ),
    db
      .select({
        purchaseOrderId: purchaseOrderItems.purchaseOrderId,
        productId: purchaseOrderItems.productId,
        quantity: purchaseOrderItems.receivedQuantity,
        unitCost: purchaseOrderItems.unitCost,
      })
      .from(purchaseOrderItems),
    db
      .select({
        id: storeProducts.id,
        name: storeProducts.name,
        taxCategory: storeProducts.taxCategory,
        taxType: storeProducts.taxType,
      })
      .from(storeProducts),
    db
      .select()
      .from(taxPayments)
      .where(
        and(lte(taxPayments.periodStart, to), gte(taxPayments.periodEnd, from))
      ),
    db
      .select()
      .from(taxDeclarations)
      .orderBy(desc(taxDeclarations.createdAt))
      .limit(50),
  ]);
  const posOrderIds = new Set(
    posRows.map(row => row.orderId).filter((id): id is number => id != null)
  );
  const orderSales = orderRows
    .filter(row => !posOrderIds.has(row.id))
    .reduce((sum, row) => sum + Number(row.grandTotal ?? row.subtotal ?? 0), 0);
  const posSalesTotal = posRows.reduce(
    (sum, row) => sum + Number(row.total ?? 0),
    0
  );
  const salesBase = posSalesTotal + orderSales;
  const purchaseIds = new Set(purchaseRows.map(row => row.id));
  const purchasesBase = purchaseItemRows
    .filter(row => purchaseIds.has(row.purchaseOrderId))
    .reduce(
      (sum, row) => sum + Number(row.unitCost ?? 0) * Number(row.quantity ?? 0),
      0
    );
  const modes = {
    vat: {
      enabled: settings.vatEnabled,
      rate: Number(settings.vatRate),
      pricesInclusive: settings.vatPricesInclusive,
    },
    excise: {
      enabled: settings.exciseEnabled,
      rate: Number(settings.exciseRate),
      pricesInclusive: settings.excisePricesInclusive,
    },
  };
  type SnapshotItem = {
    name?: string;
    productName?: string;
    lineTotal?: number | string;
    price?: number | string;
    qty?: number | string;
    quantity?: number | string;
    taxCategory?: "vat" | "excise" | "exempt";
    taxType?: "inclusive" | "exclusive" | "exempt";
  };
  const parseSnapshotItems = (
    raw: string | null | undefined
  ): SnapshotItem[] => {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter(
            (item): item is SnapshotItem =>
              typeof item === "object" && item !== null
          )
        : [];
    } catch {
      return [];
    }
  };
  const salesItems: SnapshotItem[] = [];
  let legacySalesBase = 0;
  for (const row of posRows) {
    const items = parseSnapshotItems(row.itemsJson);
    if (items.some(item => item.taxCategory || item.taxType))
      salesItems.push(...items);
    else legacySalesBase += Number(row.total ?? 0);
  }
  for (const row of orderRows) {
    if (posOrderIds.has(row.id)) continue;
    const items = parseSnapshotItems(row.storeItems);
    if (items.some(item => item.taxCategory || item.taxType))
      salesItems.push(...items);
    else legacySalesBase += Number(row.grandTotal ?? row.subtotal ?? 0);
  }
  const classifiedSales = calculateClassifiedTax(
    salesItems.map(item => ({
      amount: Number(
        item.lineTotal ??
          Number(item.price ?? 0) * Number(item.quantity ?? item.qty ?? 0)
      ),
      taxCategory: item.taxCategory,
      taxType: item.taxType,
    })),
    modes
  );
  type ProductTaxDetail = {
    name: string;
    category: "vat" | "excise" | "exempt" | "unclassified";
    treatment: "inclusive" | "exclusive" | "exempt" | "unclassified";
    quantity: number;
    baseAmount: string;
    vatAmount: string;
    exciseAmount: string;
    totalTax: string;
  };
  const detailMap = new Map<string, ProductTaxDetail>();
  const addProductDetail = (item: {
    name?: string;
    productName?: string;
    quantity?: number | string;
    qty?: number | string;
    amount: number;
    taxCategory?: "vat" | "excise" | "exempt";
    taxType?: "inclusive" | "exclusive" | "exempt";
  }) => {
    const category = item.taxCategory ?? "unclassified";
    const treatment = item.taxType ?? "unclassified";
    const key = `${item.name ?? item.productName ?? "صنف غير مسمى"}|${category}|${treatment}`;
    const breakdown = calculateClassifiedTax(
      [
        {
          amount: item.amount,
          taxCategory: item.taxCategory,
          taxType: item.taxType,
        },
      ],
      modes
    );
    const previous = detailMap.get(key) ?? {
      name: item.name ?? item.productName ?? "صنف غير مسمى",
      category,
      treatment,
      quantity: 0,
      baseAmount: "0.000",
      vatAmount: "0.000",
      exciseAmount: "0.000",
      totalTax: "0.000",
    };
    const vat = Number(previous.vatAmount) + breakdown.vat.taxAmount;
    const excise = Number(previous.exciseAmount) + breakdown.excise.taxAmount;
    const base =
      Number(previous.baseAmount) +
      breakdown.vat.baseAmount +
      breakdown.excise.baseAmount;
    detailMap.set(key, {
      ...previous,
      quantity: previous.quantity + Number(item.quantity ?? item.qty ?? 0),
      baseAmount: formatTaxAmount(base),
      vatAmount: formatTaxAmount(vat),
      exciseAmount: formatTaxAmount(excise),
      totalTax: formatTaxAmount(vat + excise),
    });
  };
  for (const item of salesItems)
    addProductDetail({
      ...item,
      amount: Number(
        item.lineTotal ??
          Number(item.price ?? 0) * Number(item.quantity ?? item.qty ?? 0)
      ),
    });
  const purchaseProductMap = new Map(
    productRows.map(product => [product.id, product])
  );
  const purchaseItems = purchaseItemRows.filter(row =>
    purchaseIds.has(row.purchaseOrderId)
  );
  for (const row of purchaseItems) {
    const product = purchaseProductMap.get(row.productId);
    if (product)
      addProductDetail({
        name: product.name || `شراء #${row.productId}`,
        quantity: row.quantity,
        amount: Number(row.unitCost ?? 0) * Number(row.quantity ?? 0),
        taxCategory: product.taxCategory ?? undefined,
        taxType: product.taxType ?? undefined,
      });
  }
  const classifiedPurchases = calculateClassifiedTax(
    purchaseItems
      .filter(row => purchaseProductMap.has(row.productId))
      .map(row => {
        const product = purchaseProductMap.get(row.productId)!;
        return {
          amount: Number(row.unitCost ?? 0) * Number(row.quantity ?? 0),
          taxCategory: product.taxCategory,
          taxType: product.taxType,
        };
      }),
    modes
  );
  const legacyPurchasesBase = purchaseItems
    .filter(row => !purchaseProductMap.has(row.productId))
    .reduce(
      (sum, row) => sum + Number(row.unitCost ?? 0) * Number(row.quantity ?? 0),
      0
    );
  const addBreakdown = (
    classified: TaxBreakdown,
    legacyBase: number,
    mode: { enabled: boolean; rate: number; pricesInclusive: boolean }
  ): TaxBreakdown => {
    const fallback = calculateTax(legacyBase, mode);
    return {
      baseAmount: classified.baseAmount + fallback.baseAmount,
      taxAmount: classified.taxAmount + fallback.taxAmount,
      grossAmount: classified.grossAmount + fallback.grossAmount,
    };
  };
  const vatSales = addBreakdown(
    classifiedSales.vat,
    legacySalesBase,
    modes.vat
  );
  const vatPurchases = addBreakdown(
    classifiedPurchases.vat,
    legacyPurchasesBase,
    modes.vat
  );
  const exciseSales = addBreakdown(
    classifiedSales.excise,
    legacySalesBase,
    modes.excise
  );
  const excisePurchases = addBreakdown(
    classifiedPurchases.excise,
    legacyPurchasesBase,
    modes.excise
  );
  const paymentSummary = (taxType: "vat" | "excise", netTax: number) => {
    const rows = paymentRows.filter(row => row.taxType === taxType);
    const paid = rows
      .filter(row => row.status === "paid")
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const unpaid = rows
      .filter(row => row.status === "unpaid")
      .reduce((sum, row) => sum + Number(row.amount), 0);
    return {
      paid: formatTaxAmount(paid),
      unpaid: formatTaxAmount(unpaid),
      outstanding: formatTaxAmount(Math.max(0, netTax - paid)),
      records: rows,
    };
  };
  return {
    settings,
    period: { from, to },
    sales: {
      documents:
        posRows.length +
        orderRows.filter(row => !posOrderIds.has(row.id)).length,
      gross: formatTaxAmount(salesBase),
      posGross: formatTaxAmount(posSalesTotal),
      onlineGross: formatTaxAmount(orderSales),
    },
    purchases: {
      documents: purchaseRows.length,
      gross: formatTaxAmount(purchasesBase),
      suppliers: purchaseRows.map(row => row.supplierName || row.reference),
    },
    vat: {
      outputTax: formatTaxAmount(vatSales.taxAmount),
      inputTax: formatTaxAmount(vatPurchases.taxAmount),
      netTax: formatTaxAmount(vatSales.taxAmount - vatPurchases.taxAmount),
      payments: paymentSummary(
        "vat",
        vatSales.taxAmount - vatPurchases.taxAmount
      ),
    },
    excise: {
      outputTax: formatTaxAmount(exciseSales.taxAmount),
      inputTax: formatTaxAmount(excisePurchases.taxAmount),
      netTax: formatTaxAmount(
        exciseSales.taxAmount - excisePurchases.taxAmount
      ),
      payments: paymentSummary(
        "excise",
        exciseSales.taxAmount - excisePurchases.taxAmount
      ),
    },
    declarations: declarationRows,
    productDetails: Array.from(detailMap.values()).sort(
      (a, b) => Number(b.totalTax) - Number(a.totalTax)
    ),
  };
}

function buildEmptyTaxReport(
  settings: TaxSettings | typeof DEFAULT_TAX_SETTINGS,
  from: Date,
  to: Date
) {
  const zero = {
    outputTax: "0.000",
    inputTax: "0.000",
    netTax: "0.000",
    payments: {
      paid: "0.000",
      unpaid: "0.000",
      outstanding: "0.000",
      records: [],
    },
  };
  return {
    settings,
    period: { from, to },
    sales: {
      documents: 0,
      gross: "0.000",
      posGross: "0.000",
      onlineGross: "0.000",
    },
    purchases: { documents: 0, gross: "0.000", suppliers: [] as string[] },
    vat: zero,
    excise: zero,
    declarations: [],
    productDetails: [],
  };
}

export async function listTaxPayments(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(taxPayments)
    .orderBy(desc(taxPayments.periodEnd), desc(taxPayments.id))
    .limit(limit);
}

export async function createTaxPayment(input: {
  taxType: "vat" | "excise";
  periodStart: Date;
  periodEnd: Date;
  amount: string;
  status: "paid" | "unpaid";
  paymentReference?: string | null;
  paidAt?: Date | null;
  notes?: string | null;
  createdByAdminId?: number | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(taxPayments).values({
    ...input,
    paymentReference: input.paymentReference?.trim() || null,
    notes: input.notes?.trim() || null,
  });
  return Number(result[0].insertId);
}

export async function createTaxDeclaration(input: {
  taxType: "vat" | "excise";
  periodStart: Date;
  periodEnd: Date;
  outputTax: string;
  inputTax: string;
  netTax: string;
  reference?: string | null;
  createdByAdminId?: number | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db
    .insert(taxDeclarations)
    .values({ ...input, reference: input.reference?.trim() || null });
  return Number(result[0].insertId);
}

export async function updateTaxDeclarationStatus(
  id: number,
  status: "draft" | "submitted" | "accepted" | "rejected",
  reference?: string | null
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(taxDeclarations)
    .set({
      status,
      reference: reference?.trim() || undefined,
      submittedAt: status === "submitted" ? new Date() : undefined,
    })
    .where(eq(taxDeclarations.id, id));
  return { success: true };
}

// ==================== POS TERMINAL SETTINGS ====================
// لكل محطة سجل إعدادات مستقل حتى لا تتشارك الأجهزة التفضيلات التشغيلية.
const DEFAULT_POS_TERMINAL = {
  code: "POS-001",
  name: "نقطة البيع الرئيسية",
  nameEn: "Main sales counter",
} as const;

async function ensureDefaultPosTerminal() {
  const db = await getDb();
  if (!db) return;
  const existing = await db
    .select({ id: posTerminals.id })
    .from(posTerminals)
    .limit(1);
  if (existing.length > 0) return;
  await db.insert(posTerminals).values(DEFAULT_POS_TERMINAL);
}

export async function listPosTerminals() {
  const db = await getDb();
  if (!db) return [];
  await ensureDefaultPosTerminal();
  return db
    .select()
    .from(posTerminals)
    .where(eq(posTerminals.isActive, true))
    .orderBy(posTerminals.name, posTerminals.id);
}

/** بيانات المرجع التي تحتاجها شاشة MPos في طلب واحد وبصلاحية POS. */
export async function getMposReferenceData() {
  const [products, customers, taxSettings] = await Promise.all([
    getAllStoreProducts(),
    listAllCustomers(),
    getTaxSettings(),
  ]);
  return { products, customers, taxSettings };
}

export async function listAllPosTerminals() {
  const db = await getDb();
  if (!db) return [];
  await ensureDefaultPosTerminal();
  return db
    .select()
    .from(posTerminals)
    .orderBy(posTerminals.name, posTerminals.id);
}

export async function createPosTerminal(input: {
  code: string;
  name: string;
  nameEn?: string | null;
  branchId?: number | null;
  assignedCashierAdminId?: number | null;
  openShiftAlertMinutes?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(posTerminals).values(input);
  const rows = await db
    .select()
    .from(posTerminals)
    .where(eq(posTerminals.code, input.code))
    .limit(1);
  return rows[0];
}

export async function updatePosTerminal(input: {
  terminalId: number;
  code: string;
  name: string;
  nameEn?: string | null;
  branchId?: number | null;
  assignedCashierAdminId?: number | null;
  openShiftAlertMinutes?: number;
  isActive: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(posTerminals)
    .set({
      code: input.code,
      name: input.name,
      nameEn: input.nameEn ?? null,
      branchId: input.branchId ?? null,
      assignedCashierAdminId: input.assignedCashierAdminId ?? null,
      openShiftAlertMinutes: input.openShiftAlertMinutes ?? 480,
      isActive: input.isActive,
    })
    .where(eq(posTerminals.id, input.terminalId));
  return getPosTerminalById(input.terminalId);
}

export async function getPosTerminalById(terminalId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(posTerminals)
    .where(eq(posTerminals.id, terminalId))
    .limit(1);
  return rows[0];
}

export async function getPosTerminalSettings(terminalId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(posTerminalSettings)
    .where(eq(posTerminalSettings.terminalId, terminalId))
    .limit(1);
  return rows[0];
}

export async function savePosTerminalSettings(input: {
  terminalId: number;
  settingsJson: string;
  updatedByAdminId: number;
  audit?: {
    adminName: string;
    previousSettingsJson: string | null;
    changedFieldsJson: string;
  };
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.transaction(async tx => {
    await tx
      .insert(posTerminalSettings)
      .values({
        terminalId: input.terminalId,
        settingsJson: input.settingsJson,
        updatedByAdminId: input.updatedByAdminId,
      })
      .onDuplicateKeyUpdate({
        set: {
          settingsJson: input.settingsJson,
          updatedByAdminId: input.updatedByAdminId,
        },
      });
    if (input.audit) {
      await tx.insert(posTerminalSettingsAudit).values({
        terminalId: input.terminalId,
        adminId: input.updatedByAdminId,
        adminName: input.audit.adminName,
        previousSettingsJson: input.audit.previousSettingsJson,
        nextSettingsJson: input.settingsJson,
        changedFieldsJson: input.audit.changedFieldsJson,
      });
    }
  });
}

export async function listPosTerminalSettingsAudit(
  terminalId: number,
  limit = 12
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(posTerminalSettingsAudit)
    .where(eq(posTerminalSettingsAudit.terminalId, terminalId))
    .orderBy(
      desc(posTerminalSettingsAudit.changedAt),
      desc(posTerminalSettingsAudit.id)
    )
    .limit(limit);
}

export async function getOpenPosCashRegisterShift(terminalId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(posCashRegisterShifts)
    .where(
      and(
        eq(posCashRegisterShifts.terminalId, terminalId),
        eq(posCashRegisterShifts.status, "open")
      )
    )
    .orderBy(
      desc(posCashRegisterShifts.openedAt),
      desc(posCashRegisterShifts.id)
    )
    .limit(1);
  return rows[0];
}

export async function openPosCashRegisterShift(input: {
  terminalId: number;
  openedByAdminId: number;
  openingBalance: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(posCashRegisterShifts).values(input);
  const rows = await db
    .select()
    .from(posCashRegisterShifts)
    .where(
      and(
        eq(posCashRegisterShifts.terminalId, input.terminalId),
        eq(posCashRegisterShifts.status, "open")
      )
    )
    .orderBy(desc(posCashRegisterShifts.id))
    .limit(1);
  return rows[0];
}

export async function closePosCashRegisterShift(input: {
  shiftId: number;
  terminalId: number;
  closedByAdminId: number;
  closingBalance: string;
  closingNote?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const postedSalesCount = await db.transaction(async (tx) => {
    const closedAt = new Date();
    const shiftResult = await tx
      .update(posCashRegisterShifts)
      .set({
        status: "closed",
        closedByAdminId: input.closedByAdminId,
        closingBalance: input.closingBalance,
        closingNote: input.closingNote ?? null,
        closedAt,
        approvalStatus: "pending",
        reviewedByAdminId: null,
        reviewedAt: null,
        reviewNote: null,
      })
      .where(
        and(
          eq(posCashRegisterShifts.id, input.shiftId),
          eq(posCashRegisterShifts.terminalId, input.terminalId),
          eq(posCashRegisterShifts.status, "open")
        )
      );
    if (Number(shiftResult[0].affectedRows ?? 0) !== 1)
      throw new Error("وردية نقاط البيع غير مفتوحة أو تم إغلاقها مسبقاً");
    const salesResult = await tx
      .update(posSales)
      .set({ postedAt: closedAt, postedByAdminId: input.closedByAdminId })
      .where(
        and(
          eq(posSales.terminalId, input.terminalId),
          eq(posSales.shiftId, input.shiftId),
          isNull(posSales.postedAt)
        )
      );
    return Number(salesResult[0].affectedRows ?? 0);
  });
  return {
    openShift: await getOpenPosCashRegisterShift(input.terminalId),
    postedSalesCount,
  };
}

export async function listPosCashRegisterShifts(
  terminalId: number,
  limit = 12
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(posCashRegisterShifts)
    .where(eq(posCashRegisterShifts.terminalId, terminalId))
    .orderBy(
      desc(posCashRegisterShifts.openedAt),
      desc(posCashRegisterShifts.id)
    )
    .limit(limit);
}

export async function getPosCashRegisterShiftById(shiftId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(posCashRegisterShifts)
    .where(eq(posCashRegisterShifts.id, shiftId))
    .limit(1);
  return rows[0];
}

export type PosShiftArchiveFilters = {
  terminalId?: number;
  branchId?: number;
  branchIds?: number[];
  approvalStatus?: "pending" | "approved" | "rejected";
  from?: Date;
  to?: Date;
  archiveState?: "active" | "archived" | "all";
  limit?: number;
};

/** سجل تقارير الإغلاق المغلقة مع فلاتر زمنية وحالة الاعتماد والأرشفة. */
export async function listPosCashRegisterShiftArchive(
  filters: PosShiftArchiveFilters = {}
) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [eq(posCashRegisterShifts.status, "closed")];
  if (filters.terminalId)
    conditions.push(eq(posCashRegisterShifts.terminalId, filters.terminalId));
  if (filters.approvalStatus)
    conditions.push(
      eq(posCashRegisterShifts.approvalStatus, filters.approvalStatus)
    );
  if (filters.from)
    conditions.push(gte(posCashRegisterShifts.closedAt, filters.from));
  if (filters.to)
    conditions.push(lte(posCashRegisterShifts.closedAt, filters.to));
  if (filters.archiveState === "archived")
    conditions.push(isNotNull(posCashRegisterShifts.archivedAt));
  if (filters.archiveState === "active")
    conditions.push(isNull(posCashRegisterShifts.archivedAt));

  const requestedBranchIds = filters.branchId
    ? [filters.branchId]
    : filters.branchIds;
  if (requestedBranchIds?.length) {
    const branchTerminals = await db
      .select({ id: posTerminals.id })
      .from(posTerminals)
      .where(inArray(posTerminals.branchId, requestedBranchIds));
    const terminalIds = branchTerminals.map(terminal => terminal.id);
    if (terminalIds.length === 0) return [];
    conditions.push(inArray(posCashRegisterShifts.terminalId, terminalIds));
  }

  const shifts = await db
    .select()
    .from(posCashRegisterShifts)
    .where(and(...conditions))
    .orderBy(
      desc(posCashRegisterShifts.closedAt),
      desc(posCashRegisterShifts.id)
    )
    .limit(Math.min(Math.max(filters.limit ?? 100, 1), 250));
  const reports = await Promise.all(
    shifts.map(shift =>
      getPosCashRegisterShiftCloseout(shift.terminalId, shift.id)
    )
  );
  return reports.filter(
    (report): report is NonNullable<typeof report> => report !== undefined
  );
}

/** ينقل التقرير المعتمد أو المرفوض إلى الأرشيف من دون أي حذف للبيانات المالية. */
export async function setPosCashRegisterShiftArchived(input: {
  shiftId: number;
  archivedByAdminId: number;
  archived: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const shift = await getPosCashRegisterShiftById(input.shiftId);
  if (!shift || shift.status !== "closed" || shift.approvalStatus === "pending")
    return undefined;
  await db
    .update(posCashRegisterShifts)
    .set({
      archivedAt: input.archived ? new Date() : null,
      archivedByAdminId: input.archived ? input.archivedByAdminId : null,
    })
    .where(eq(posCashRegisterShifts.id, input.shiftId));
  return getPosCashRegisterShiftCloseout(shift.terminalId, shift.id);
}

export async function getPosCashRegisterShiftCloseout(
  terminalId: number,
  shiftId: number
) {
  const db = await getDb();
  if (!db) return undefined;
  const [terminal, shiftRows] = await Promise.all([
    getPosTerminalById(terminalId),
    db
      .select()
      .from(posCashRegisterShifts)
      .where(
        and(
          eq(posCashRegisterShifts.id, shiftId),
          eq(posCashRegisterShifts.terminalId, terminalId)
        )
      )
      .limit(1),
  ]);
  const shift = shiftRows[0];
  if (!terminal || !shift) return undefined;
  const [openedBy, closedBy, assignedCashier, reviewedBy] = await Promise.all([
    getAdminById(shift.openedByAdminId),
    shift.closedByAdminId
      ? getAdminById(shift.closedByAdminId)
      : Promise.resolve(undefined),
    terminal.assignedCashierAdminId
      ? getAdminById(terminal.assignedCashierAdminId)
      : Promise.resolve(undefined),
    shift.reviewedByAdminId
      ? getAdminById(shift.reviewedByAdminId)
      : Promise.resolve(undefined),
  ]);
  const openingBalance = Number(shift.openingBalance ?? 0);
  const closingBalance = Number(shift.closingBalance ?? 0);
  return {
    terminal,
    shift,
    openedByName: openedBy?.name ?? "—",
    closedByName: closedBy?.name ?? "—",
    assignedCashierName: assignedCashier?.name ?? null,
    reviewedByName: reviewedBy?.name ?? null,
    difference: (closingBalance - openingBalance).toFixed(3),
  };
}

/** تقارير الإغلاق المغلقة التي تنتظر قراراً إدارياً نهائياً. */
export async function listPendingPosCashRegisterShiftReviews(
  limit = 24,
  branchIds?: number[] | null
) {
  if (Array.isArray(branchIds) && branchIds.length === 0) return [];
  const reports = await listPosCashRegisterShiftArchive({
    approvalStatus: "pending",
    archiveState: "all",
    limit: 250,
  });
  const scopedReports = branchIds
    ? reports.filter(
        report =>
          report.terminal.branchId !== null &&
          branchIds.includes(report.terminal.branchId)
      )
    : reports;
  return scopedReports.slice(0, Math.min(limit, 100));
}

/** يثبت قرار المراجعة مرة واحدة، ولا يسمح باستبدال قرار صدر سابقاً. */
export async function reviewPosCashRegisterShift(input: {
  shiftId: number;
  reviewedByAdminId: number;
  decision: "approved" | "rejected";
  reviewNote?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db
    .select()
    .from(posCashRegisterShifts)
    .where(eq(posCashRegisterShifts.id, input.shiftId))
    .limit(1);
  const shift = rows[0];
  if (!shift || shift.status !== "closed" || shift.approvalStatus !== "pending")
    return undefined;
  await db
    .update(posCashRegisterShifts)
    .set({
      approvalStatus: input.decision,
      reviewedByAdminId: input.reviewedByAdminId,
      reviewedAt: new Date(),
      reviewNote: input.reviewNote?.trim() || null,
    })
    .where(
      and(
        eq(posCashRegisterShifts.id, input.shiftId),
        eq(posCashRegisterShifts.approvalStatus, "pending")
      )
    );
  return getPosCashRegisterShiftCloseout(shift.terminalId, shift.id);
}

/** لوحة مراقبة موحدة: تغطي المحطات النشطة والمعطلة مع الوردية والتنبيه وعدد تقارير المراجعة. */
export async function getPosTerminalStatusBoard() {
  const db = await getDb();
  if (!db) return [];
  const [terminals, openShifts, pendingReviews, closedShifts] =
    await Promise.all([
      listAllPosTerminals(),
      db
        .select()
        .from(posCashRegisterShifts)
        .where(eq(posCashRegisterShifts.status, "open")),
      db
        .select()
        .from(posCashRegisterShifts)
        .where(
          and(
            eq(posCashRegisterShifts.status, "closed"),
            eq(posCashRegisterShifts.approvalStatus, "pending")
          )
        ),
      db
        .select()
        .from(posCashRegisterShifts)
        .where(eq(posCashRegisterShifts.status, "closed")),
    ]);
  const now = Date.now();
  const openByTerminal = new Map(
    openShifts.map(shift => [shift.terminalId, shift])
  );
  const pendingCountByTerminal = new Map<number, number>();
  for (const shift of pendingReviews) {
    pendingCountByTerminal.set(
      shift.terminalId,
      (pendingCountByTerminal.get(shift.terminalId) ?? 0) + 1
    );
  }
  const latestClosedByTerminal = new Map<
    number,
    (typeof closedShifts)[number]
  >();
  for (const shift of closedShifts) {
    const current = latestClosedByTerminal.get(shift.terminalId);
    if (
      !current ||
      (shift.closedAt?.getTime() ?? 0) > (current.closedAt?.getTime() ?? 0)
    )
      latestClosedByTerminal.set(shift.terminalId, shift);
  }
  return terminals.map(terminal => {
    const openShift = openByTerminal.get(terminal.id) ?? null;
    const elapsedMinutes = openShift
      ? Math.max(
          0,
          Math.floor((now - new Date(openShift.openedAt).getTime()) / 60_000)
        )
      : 0;
    const alertMinutes = terminal.openShiftAlertMinutes ?? 480;
    return {
      terminal,
      openShift,
      latestClosedShift: latestClosedByTerminal.get(terminal.id) ?? null,
      pendingReviewCount: pendingCountByTerminal.get(terminal.id) ?? 0,
      elapsedMinutes,
      alertMinutes,
      isOverdue: Boolean(openShift && elapsedMinutes >= alertMinutes),
    };
  });
}

export async function listOverduePosCashRegisterShifts() {
  const db = await getDb();
  if (!db) return [];
  const [openShifts, terminals] = await Promise.all([
    db
      .select()
      .from(posCashRegisterShifts)
      .where(eq(posCashRegisterShifts.status, "open")),
    listAllPosTerminals(),
  ]);
  const terminalsById = new Map(
    terminals.map(terminal => [terminal.id, terminal])
  );
  const now = Date.now();
  return openShifts
    .map(shift => {
      const terminal = terminalsById.get(shift.terminalId);
      if (!terminal) return null;
      const alertMinutes = terminal.openShiftAlertMinutes ?? 480;
      const elapsedMinutes = Math.floor(
        (now - new Date(shift.openedAt).getTime()) / 60_000
      );
      if (elapsedMinutes < alertMinutes) return null;
      return { shift, terminal, alertMinutes, elapsedMinutes };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((left, right) => right.elapsedMinutes - left.elapsedMinutes);
}

// ==================== شرائح البنر الإعلاني ====================
// جلب جميع شرائح جمهور معين (للإدارة — تشمل المعطلة وخارج الجدولة)
export async function listBannerSlides(audience: "driver" | "customer") {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(bannerSlides)
    .where(eq(bannerSlides.audience, audience))
    .orderBy(bannerSlides.sortOrder, bannerSlides.id);
}

// جلب الشرائح النشطة فقط (مفعّلة وضمن نافذة الجدولة) — للعرض العام
export async function listActiveBannerSlides(audience: "driver" | "customer") {
  const db = await getDb();
  if (!db) return [];
  const now = Date.now();
  return db
    .select()
    .from(bannerSlides)
    .where(
      and(
        eq(bannerSlides.audience, audience),
        eq(bannerSlides.enabled, 1),
        or(isNull(bannerSlides.startAt), lte(bannerSlides.startAt, now)),
        or(isNull(bannerSlides.endAt), gte(bannerSlides.endAt, now))
      )
    )
    .orderBy(bannerSlides.sortOrder, bannerSlides.id)
    .limit(5);
}

// استبدال كامل شرائح جمهور معين (حفظ من الإدارة) مع الإبقاء على الإحصائيات للشرائح الموجودة
// يعيد قائمة الشرائح المفعّلة التي لم يُرسل لها إشعار تلقائي بعد (للربط مع نظام الإشعارات)
export async function replaceBannerSlides(
  audience: "driver" | "customer",
  slides: Array<
    Omit<InsertBannerSlide, "audience" | "sortOrder" | "views" | "clicks"> & {
      id?: number;
    }
  >
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db
    .select()
    .from(bannerSlides)
    .where(eq(bannerSlides.audience, audience));
  const keptIds = new Set<number>();
  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const values = {
      imageUrl: s.imageUrl ?? "",
      title: s.title ?? "",
      text: s.text ?? "",
      linkUrl: s.linkUrl ?? "",
      enabled: s.enabled ?? 1,
      startAt: s.startAt ?? null,
      endAt: s.endAt ?? null,
      sortOrder: i,
    };
    if (s.id && existing.some(e => e.id === s.id)) {
      keptIds.add(s.id);
      await db
        .update(bannerSlides)
        .set(values)
        .where(eq(bannerSlides.id, s.id));
    } else {
      const result = await db
        .insert(bannerSlides)
        .values({ ...values, audience });
      const newId = Number(
        (result as unknown as [{ insertId: number }])[0]?.insertId ?? 0
      );
      if (newId) keptIds.add(newId);
    }
  }
  const toDelete = existing.filter(e => !keptIds.has(e.id)).map(e => e.id);
  if (toDelete.length > 0) {
    await db.delete(bannerSlides).where(inArray(bannerSlides.id, toDelete));
  }
  // الشرائح المفعّلة حالياً (بعد الحفظ) التي لم يُرسل لها إشعار من قبل
  if (keptIds.size === 0) return [];
  const current = await db
    .select()
    .from(bannerSlides)
    .where(
      and(
        eq(bannerSlides.audience, audience),
        inArray(bannerSlides.id, Array.from(keptIds))
      )
    );
  return current.filter(s => s.enabled === 1 && !s.notifiedAt);
}

// تعليم شرائح بنر بأن الإشعار التلقائي أُرسل لها
export async function markBannerSlidesNotified(slideIds: number[]) {
  const db = await getDb();
  if (!db || slideIds.length === 0) return;
  await db
    .update(bannerSlides)
    .set({ notifiedAt: Date.now() })
    .where(inArray(bannerSlides.id, slideIds));
}

// تسجيل مشاهدات لمجموعة شرائح (تُستدعى عند عرض البنر)
export async function recordBannerViews(slideIds: number[]) {
  const db = await getDb();
  if (!db || slideIds.length === 0) return;
  await db
    .update(bannerSlides)
    .set({ views: sql`${bannerSlides.views} + 1` })
    .where(inArray(bannerSlides.id, slideIds));
}

// تسجيل نقرة على شريحة
export async function recordBannerClick(slideId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(bannerSlides)
    .set({ clicks: sql`${bannerSlides.clicks} + 1` })
    .where(eq(bannerSlides.id, slideId));
}

// ==================== الأرشفة التلقائية وحذف البيانات التجريبية ====================
// أرشفة الطلبات المسلّمة الأقدم من عدد أيام محدد (افتراضياً 90 يوماً)
export async function archiveOldDeliveredOrders(days = 90) {
  const db = await getDb();
  if (!db) return { archived: 0 };
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const result = await db
    .update(orders)
    .set({ isArchived: true, archivedAt: new Date() })
    .where(
      and(
        eq(orders.isArchived, false),
        eq(orders.status, "delivered"),
        lte(orders.deliveredAt, cutoff)
      )
    );
  const affected =
    (result as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 0;
  return { archived: affected };
}

// حذف جميع بيانات الطلبات التجريبية (الطلبات وتوابعها) مع الإبقاء على العملاء والمندوبين والإدارة
export async function purgeOrdersData() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const countRows = await db.select({ c: sql<number>`COUNT(*)` }).from(orders);
  const ordersCount = Number(countRows[0]?.c ?? 0);
  await db.delete(ratings);
  await db.delete(orderReassignments);
  await db.delete(notifications);
  await db.delete(orders);
  await db.delete(driverLocationHistory);
  return { deletedOrders: ordersCount };
}

/**
 * معاينة البيانات التجريبية القابلة للحذف قبل تنفيذ التنظيف.
 * تُصنِّف العملاء عبر `classifyCustomer` وتحمي كل عميل له طلب حقيقي
 * (رقمه يبدأ بـ ORD- أو ST-)، وتعدّ الطلبات التجريبية بالبادئات TST-/STT-.
 */
export async function previewTestData() {
  const db = await getDb();
  const empty = {
    testOrders: 0,
    storeTestOrders: 0,
    totalOrders: 0,
    testCustomers: 0,
    protectedCustomers: 0,
    totalCustomers: 0,
    sampleTestCustomers: [] as {
      id: number;
      name: string;
      phone: string;
      reason: string;
    }[],
    sampleProtectedCustomers: [] as {
      id: number;
      name: string;
      phone: string;
    }[],
    testDrivers: 0,
    protectedDrivers: 0,
    testAdmins: 0,
    protectedAdmins: 0,
    testUsers: 0,
    protectedUsers: 0,
    sampleTestDrivers: [] as { id: number; name: string; username: string }[],
    sampleProtectedDrivers: [] as {
      id: number;
      name: string;
      username: string;
    }[],
    sampleTestAdmins: [] as { id: number; name: string; username: string }[],
    sampleTestUsers: [] as {
      id: number;
      name: string | null;
      email: string | null;
    }[],
  };
  if (!db) return empty;

  const [ordersTotalRow] = await db
    .select({ c: sql<number>`COUNT(*)` })
    .from(orders);
  const [testOrdersRow] = await db
    .select({ c: sql<number>`COUNT(*)` })
    .from(orders)
    .where(like(orders.orderNumber, `${TEST_ORDER_PREFIX}%`));
  const [storeTestOrdersRow] = await db
    .select({ c: sql<number>`COUNT(*)` })
    .from(orders)
    .where(like(orders.orderNumber, `${TEST_STORE_ORDER_PREFIX}%`));

  // عدد الطلبات الحقيقية لكل عميل (ORD- أو ST- فقط، مع استثناء STT-)
  const realOrderRows = await db
    .select({ customerId: orders.customerId, orderNumber: orders.orderNumber })
    .from(orders);
  const realCounts = new Map<number, number>();
  for (const r of realOrderRows) {
    if (isTestOrderNumber(r.orderNumber)) continue;
    realCounts.set(r.customerId, (realCounts.get(r.customerId) ?? 0) + 1);
  }

  const customerRows = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers);

  const testList: {
    id: number;
    name: string;
    phone: string;
    reason: string;
  }[] = [];
  const protectedList: { id: number; name: string; phone: string }[] = [];
  for (const c of customerRows) {
    const verdict = classifyCustomer({
      id: c.id,
      name: c.name,
      phone: c.phone,
      realOrdersCount: realCounts.get(c.id) ?? 0,
    });
    if (verdict.isTest)
      testList.push({
        id: c.id,
        name: c.name,
        phone: c.phone,
        reason: verdict.reason,
      });
    else protectedList.push({ id: c.id, name: c.name, phone: c.phone });
  }

  const driverRows = await db
    .select({ id: drivers.id, name: drivers.name, username: drivers.username })
    .from(drivers);
  const testDrivers = driverRows.filter(
    d =>
      isTestDriverName(d.name) ||
      isTestDriverUsername(d.username) ||
      isTestAccount(d.username)
  );
  const protectedDrivers = driverRows.filter(
    d => !testDrivers.some(testDriver => testDriver.id === d.id)
  );
  const adminRows = await db
    .select({ id: admins.id, name: admins.name, username: admins.username })
    .from(admins);
  const testAdmins = adminRows.filter(
    a => a.username.toLowerCase() !== "admin"
  );
  const userRows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      openId: users.openId,
    })
    .from(users);
  const testUsers = userRows.filter(
    u =>
      isTestAccount(u.name ?? "") ||
      isTestAccount(u.email ?? "") ||
      isTestAccount(u.openId)
  );

  return {
    testOrders: Number(testOrdersRow?.c ?? 0),
    storeTestOrders: Number(storeTestOrdersRow?.c ?? 0),
    totalOrders: Number(ordersTotalRow?.c ?? 0),
    testCustomers: testList.length,
    protectedCustomers: protectedList.length,
    totalCustomers: customerRows.length,
    sampleTestCustomers: testList.slice(0, 15),
    sampleProtectedCustomers: protectedList.slice(0, 15),
    testDrivers: testDrivers.length,
    protectedDrivers: driverRows.length - testDrivers.length,
    testAdmins: testAdmins.length,
    protectedAdmins: adminRows.length - testAdmins.length,
    testUsers: testUsers.length,
    protectedUsers: userRows.length - testUsers.length,
    sampleTestDrivers: testDrivers.slice(0, 10),
    sampleProtectedDrivers: protectedDrivers.slice(0, 10),
    sampleTestAdmins: testAdmins.slice(0, 10),
    sampleTestUsers: testUsers
      .slice(0, 10)
      .map(({ id, name, email }) => ({ id, name, email })),
  };
}

/**
 * تنظيف البيانات التجريبية فقط:
 * - الطلبات ذات البادئات TST-/STT- (تشمل طلبات المتجر التجريبية) وما يتعلق بها.
 * - العملاء المصنَّفين تجريبيين، مع الإبقاء على كل عميل له طلب حقيقي أو
 *   يبدو مسجَّلاً فعلياً من بوابة التسجيل.
 * لا تحذف هذه الدالة الطلبات الحقيقية إطلاقاً.
 */
export async function purgeTestDataOnly() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  // 1) معرّفات الطلبات التجريبية
  const testOrderRows = await db
    .select({ id: orders.id, orderNumber: orders.orderNumber })
    .from(orders)
    .where(
      or(
        like(orders.orderNumber, `${TEST_ORDER_PREFIX}%`),
        like(orders.orderNumber, `${TEST_STORE_ORDER_PREFIX}%`)
      )
    );
  const testOrderIds = testOrderRows.map(r => r.id);
  const storeTestCount = testOrderRows.filter(r =>
    r.orderNumber.startsWith(TEST_STORE_ORDER_PREFIX)
  ).length;

  if (testOrderIds.length > 0) {
    // الحذف بدفعات لتفادي استعلامات IN ضخمة
    const chunkSize = 300;
    for (let i = 0; i < testOrderIds.length; i += chunkSize) {
      const chunk = testOrderIds.slice(i, i + chunkSize);
      await db.delete(ratings).where(inArray(ratings.orderId, chunk));
      await db
        .delete(orderReassignments)
        .where(inArray(orderReassignments.orderId, chunk));
      await db
        .delete(notifications)
        .where(inArray(notifications.orderId, chunk));
      await db.delete(orders).where(inArray(orders.id, chunk));
    }
  }

  // 2) تصنيف العملاء بعد حذف الطلبات التجريبية (فالمتبقي حقيقي)
  const realOrderRows = await db
    .select({ customerId: orders.customerId, orderNumber: orders.orderNumber })
    .from(orders);
  const realCounts = new Map<number, number>();
  for (const r of realOrderRows) {
    if (isTestOrderNumber(r.orderNumber)) continue;
    realCounts.set(r.customerId, (realCounts.get(r.customerId) ?? 0) + 1);
  }
  const customerRows = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers);
  const testCustomerIds: number[] = [];
  for (const c of customerRows) {
    const verdict = classifyCustomer({
      id: c.id,
      name: c.name,
      phone: c.phone,
      realOrdersCount: realCounts.get(c.id) ?? 0,
    });
    if (verdict.isTest) testCustomerIds.push(c.id);
  }

  let deletedCustomers = 0;
  if (testCustomerIds.length > 0) {
    const chunkSize = 300;
    for (let i = 0; i < testCustomerIds.length; i += chunkSize) {
      const chunk = testCustomerIds.slice(i, i + chunkSize);
      await db
        .delete(sessions)
        .where(
          and(
            eq(sessions.userType, "customer"),
            inArray(sessions.userId, chunk)
          )
        );
      await db.delete(customers).where(inArray(customers.id, chunk));
      deletedCustomers += chunk.length;
    }
  }

  // 3) حذف المناديب التجريبيين فقط؛ المناديب الذين أضافهم المدير لا يطابقون هذه القواعد فيبقون.
  const driverRows = await db
    .select({ id: drivers.id, name: drivers.name, username: drivers.username })
    .from(drivers);
  const testDriverIds = driverRows
    .filter(
      d =>
        isTestDriverName(d.name) ||
        isTestDriverUsername(d.username) ||
        isTestAccount(d.username)
    )
    .map(d => d.id);
  if (testDriverIds.length > 0) {
    const activeDriverOrders = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        driverId: orders.driverId,
      })
      .from(orders)
      .where(
        and(
          inArray(orders.driverId, testDriverIds),
          inArray(orders.status, ["accepted", "in_delivery"])
        )
      );
    if (activeDriverOrders.length > 0) {
      throw new Error(
        `لا يمكن تنظيف المناديب التجريبيين حالياً؛ توجد ${activeDriverOrders.length} طلبات نشطة مرتبطة بهم.`
      );
    }
  }
  if (testDriverIds.length > 0) {
    const chunkSize = 300;
    for (let i = 0; i < testDriverIds.length; i += chunkSize) {
      const chunk = testDriverIds.slice(i, i + chunkSize);
      await db
        .delete(sessions)
        .where(
          and(eq(sessions.userType, "driver"), inArray(sessions.userId, chunk))
        );
      await db
        .delete(conversationMessages)
        .where(inArray(conversationMessages.driverId, chunk));
      await db
        .delete(driverLocationHistory)
        .where(inArray(driverLocationHistory.driverId, chunk));
      await db.delete(drivers).where(inArray(drivers.id, chunk));
    }
  }

  // 4) حذف الحسابات التجريبية فقط مع حماية username=@admin صراحة.
  const adminRows = await db
    .select({ id: admins.id, name: admins.name, username: admins.username })
    .from(admins);
  const testAdminIds = adminRows
    .filter(a => a.username.toLowerCase() !== "admin")
    .map(a => a.id);
  if (testAdminIds.length > 0) {
    await db
      .delete(sessions)
      .where(
        and(
          eq(sessions.userType, "admin"),
          inArray(sessions.userId, testAdminIds)
        )
      );
    await db.delete(admins).where(inArray(admins.id, testAdminIds));
  }
  const userRows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      openId: users.openId,
    })
    .from(users);
  const testUserIds = userRows
    .filter(
      u =>
        isTestAccount(u.name ?? "") ||
        isTestAccount(u.email ?? "") ||
        isTestAccount(u.openId)
    )
    .map(u => u.id);
  if (testUserIds.length > 0)
    await db.delete(users).where(inArray(users.id, testUserIds));

  return {
    deletedOrders: testOrderIds.length,
    deletedStoreOrders: storeTestCount,
    deletedCustomers,
    deletedDrivers: testDriverIds.length,
    deletedAdmins: testAdminIds.length,
    deletedUsers: testUserIds.length,
  };
}

// ==================== DELETE CUSTOMER / DRIVER ====================
export async function customerHasActiveOrder(customerId: number) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.customerId, customerId),
        inArray(orders.status, ["new", "accepted", "in_delivery"])
      )
    )
    .limit(1);
  return rows.length > 0;
}

export async function deleteCustomerById(customerId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .delete(sessions)
    .where(
      and(eq(sessions.userType, "customer"), eq(sessions.userId, customerId))
    );
  await db.delete(customers).where(eq(customers.id, customerId));
}

export async function driverHasActiveOrder(driverId: number) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.driverId, driverId),
        inArray(orders.status, ["accepted", "in_delivery"])
      )
    )
    .limit(1);
  return rows.length > 0;
}

export async function deleteDriverById(driverId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .delete(sessions)
    .where(and(eq(sessions.userType, "driver"), eq(sessions.userId, driverId)));
  await db.delete(drivers).where(eq(drivers.id, driverId));
}

// ==================== RATINGS ====================
export async function createRating(data: InsertRating) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(ratings).values(data);
  return result[0].insertId;
}

export async function getRatingByOrderId(orderId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(ratings)
    .where(eq(ratings.orderId, orderId))
    .limit(1);
  return result[0];
}

// آخر طلب مُسلَّم للعميل لم يُقيَّم بعد
export async function getUnratedDeliveredOrder(customerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const delivered = await db
    .select()
    .from(orders)
    .where(
      and(eq(orders.customerId, customerId), eq(orders.status, "delivered"))
    )
    .orderBy(desc(orders.deliveredAt))
    .limit(1);
  const order = delivered[0];
  if (!order || !order.driverId) return undefined;
  const existing = await getRatingByOrderId(order.id);
  if (existing) return undefined;
  return order;
}

export async function getRatingsByDriver(driverId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(ratings)
    .where(eq(ratings.driverId, driverId))
    .orderBy(desc(ratings.createdAt));
}

// متوسط التقييم وعدد التقييمات لكل مندوب
export async function getDriverRatingStats() {
  const db = await getDb();
  if (!db) return [] as { driverId: number; average: number; count: number }[];
  const all = await db.select().from(ratings);
  const map = new Map<number, { sum: number; count: number }>();
  for (const r of all) {
    const entry = map.get(r.driverId) ?? { sum: 0, count: 0 };
    entry.sum += r.stars;
    entry.count += 1;
    map.set(r.driverId, entry);
  }
  return Array.from(map.entries()).map(([driverId, { sum, count }]) => ({
    driverId,
    average: Math.round((sum / count) * 10) / 10,
    count,
  }));
}

// إحصائية تقييم مندوب واحد (للعميل في بطاقة التتبع)
export async function getDriverRatingSummary(driverId: number) {
  const db = await getDb();
  if (!db) return { average: null as number | null, count: 0 };
  const list = await db
    .select()
    .from(ratings)
    .where(eq(ratings.driverId, driverId));
  if (list.length === 0) return { average: null as number | null, count: 0 };
  const sum = list.reduce((acc, r) => acc + r.stars, 0);
  return {
    average: Math.round((sum / list.length) * 10) / 10,
    count: list.length,
  };
}

// تقييمات مندوب مع تفاصيل الطلب واسم العميل (لنافذة الإدارة)
export async function getDriverRatingsDetailed(driverId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: ratings.id,
      stars: ratings.stars,
      comment: ratings.comment,
      createdAt: ratings.createdAt,
      customerName: customers.name,
      customerPhone: customers.phone,
      orderNumber: orders.orderNumber,
    })
    .from(ratings)
    .leftJoin(customers, eq(ratings.customerId, customers.id))
    .leftJoin(orders, eq(ratings.orderId, orders.id))
    .where(eq(ratings.driverId, driverId))
    .orderBy(desc(ratings.createdAt));
}

// أفضل المندوبين: متوسط التقييم + عدد التقييمات + عدد الطلبات المسلمة
export async function getTopDrivers() {
  const db = await getDb();
  if (!db) return [];
  const allDrivers = await db.select().from(drivers);
  const allRatings = await db.select().from(ratings);
  const deliveredOrders = await db
    .select({ driverId: orders.driverId })
    .from(orders)
    .where(eq(orders.status, "delivered"));

  const ratingMap = new Map<number, { sum: number; count: number }>();
  for (const r of allRatings) {
    const entry = ratingMap.get(r.driverId) ?? { sum: 0, count: 0 };
    entry.sum += r.stars;
    entry.count += 1;
    ratingMap.set(r.driverId, entry);
  }
  const deliveredMap = new Map<number, number>();
  for (const o of deliveredOrders) {
    if (o.driverId)
      deliveredMap.set(o.driverId, (deliveredMap.get(o.driverId) ?? 0) + 1);
  }

  return allDrivers
    .map(d => {
      const r = ratingMap.get(d.id);
      return {
        driverId: d.id,
        name: d.name,
        phone: d.phone,
        averageRating: r ? Math.round((r.sum / r.count) * 10) / 10 : null,
        ratingCount: r?.count ?? 0,
        deliveredCount: deliveredMap.get(d.id) ?? 0,
      };
    })
    .filter(d => d.ratingCount > 0 || d.deliveredCount > 0)
    .sort((a, b) => {
      const avgDiff = (b.averageRating ?? 0) - (a.averageRating ?? 0);
      if (avgDiff !== 0) return avgDiff;
      return b.deliveredCount - a.deliveredCount;
    });
}

// ==================== BRANCHES ====================
export async function getAllBranches() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(branches).orderBy(desc(branches.isMain), branches.displayOrder, branches.id);
}

export async function getBranchById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(branches)
    .where(eq(branches.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getMainBranch() {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(branches)
    .where(eq(branches.isMain, true))
    .limit(1);
  if (rows[0]) return rows[0];
  const any = await db.select().from(branches).limit(1);
  return any[0] ?? null;
}

export async function createBranch(data: InsertBranch) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(branches).values(data);
  const id = result[0].insertId;
  if (data.isMain) await keepOneMainBranch(id);
  return id;
}

/** فرع رئيسي واحد فقط: جعل فرع رئيسياً يلغي ذلك عن البقية. */
async function keepOneMainBranch(id: number) {
  const db = await getDb();
  await db?.update(branches).set({ isMain: false }).where(and(eq(branches.isMain, true), ne(branches.id, id)));
}

export async function updateBranch(id: number, data: Partial<InsertBranch>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(branches).set(data).where(eq(branches.id, id));
  if (data.isMain) await keepOneMainBranch(id);
}

export async function deleteBranchById(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(branches).where(eq(branches.id, id));
  // فك ربط المناديب المرتبطين بالفرع المحذوف
  await db
    .update(drivers)
    .set({ branchId: null })
    .where(eq(drivers.branchId, id));
}

export async function countDriversInBranch(branchId: number) {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ id: drivers.id })
    .from(drivers)
    .where(eq(drivers.branchId, branchId));
  return rows.length;
}

// ==================== ACTIVE ORDERS REPORT ====================
// الطلبات المقبولة/قيد التوصيل مع بيانات المندوب — لتقرير المدة منذ القبول
export async function getActiveOrdersReport(driverId?: number) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [inArray(orders.status, ["accepted", "in_delivery"])];
  if (driverId) conditions.push(eq(orders.driverId, driverId));
  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      products: orders.products,
      acceptedAt: orders.acceptedAt,
      pickedUpAt: orders.pickedUpAt,
      createdAt: orders.createdAt,
      driverId: orders.driverId,
      driverName: drivers.name,
      customerId: orders.customerId,
      customerName: customers.name,
    })
    .from(orders)
    .leftJoin(drivers, eq(orders.driverId, drivers.id))
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .where(and(...conditions))
    .orderBy(orders.acceptedAt);
  return rows;
}

/**
 * بيانات لوحة متابعة استجابة المناديب.
 * تجمع طلبات آخر فترة زمنية لقياس الأداء، والطلبات النشطة مهما كان تاريخها
 * حتى لا تُخفى أي حالة متأخرة ما زالت تحتاج إلى تدخل.
 */
export async function getDeliveryResponseMonitoringReport(
  since: Date,
  filters?: { branchId?: number; area?: string }
) {
  const db = await getDb();
  if (!db)
    return {
      recentOrders: [],
      activeOrders: [],
      drivers: [],
      filterOptions: { branches: [], areas: [] },
    };

  const orderFields = {
    id: orders.id,
    orderNumber: orders.orderNumber,
    status: orders.status,
    createdAt: orders.createdAt,
    acceptedAt: orders.acceptedAt,
    pickedUpAt: orders.pickedUpAt,
    deliveredAt: orders.deliveredAt,
    estimatedMinutes: orders.estimatedMinutes,
    driverId: orders.driverId,
    driverName: drivers.name,
    driverBranchId: drivers.branchId,
    driverBranchName: branches.name,
    customerName: customers.name,
    customerArea: customers.area,
  };
  const trackedStatuses = ["accepted", "in_delivery", "delivered"] as const;
  const reportFilters = [
    ...(filters?.branchId ? [eq(drivers.branchId, filters.branchId)] : []),
    ...(filters?.area ? [eq(customers.area, filters.area)] : []),
  ];
  const recentOrders = await db
    .select(orderFields)
    .from(orders)
    .leftJoin(drivers, eq(orders.driverId, drivers.id))
    .leftJoin(branches, eq(drivers.branchId, branches.id))
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .where(
      and(
        inArray(orders.status, trackedStatuses),
        gte(orders.createdAt, since),
        ...reportFilters
      )
    )
    .orderBy(desc(orders.createdAt));
  const activeOrders = await db
    .select(orderFields)
    .from(orders)
    .leftJoin(drivers, eq(orders.driverId, drivers.id))
    .leftJoin(branches, eq(drivers.branchId, branches.id))
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .where(
      and(inArray(orders.status, ["accepted", "in_delivery"]), ...reportFilters)
    )
    .orderBy(orders.acceptedAt);
  const driverRows = await db
    .select({
      id: drivers.id,
      name: drivers.name,
      phone: drivers.phone,
      isOnline: drivers.isOnline,
      isAvailable: drivers.isAvailable,
      city: drivers.city,
      lastLocationUpdate: drivers.lastLocationUpdate,
    })
    .from(drivers)
    .where(eq(drivers.isActive, true))
    .orderBy(drivers.name);

  const branchRows = await db
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .orderBy(branches.name);
  const areaRows = await db
    .selectDistinct({ area: customers.area })
    .from(customers)
    .where(isNotNull(customers.area))
    .orderBy(customers.area);

  return {
    recentOrders,
    activeOrders,
    drivers: driverRows,
    filterOptions: {
      branches: branchRows,
      areas: areaRows
        .map(row => row.area)
        .filter((area): area is string => Boolean(area)),
    },
  };
}

export async function createDriverDelayWhatsAppAlert(data: {
  orderId: number;
  orderNumber: string;
  driverId: number;
  driverName: string;
  recipientPhone: string;
  message: string;
  deliveryStatus: "sent" | "failed" | "skipped";
  failureReason?: string | null;
  sentByAdminId?: number | null;
  batchId?: string | null;
  isBulk?: boolean;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(driverDelayWhatsAppAlerts).values({
    ...data,
    failureReason: data.failureReason ?? null,
    sentByAdminId: data.sentByAdminId ?? null,
    batchId: data.batchId ?? null,
    isBulk: data.isBulk ?? false,
  });
}

export async function listDriverDelayWhatsAppAlerts(limit = 60) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(driverDelayWhatsAppAlerts)
    .orderBy(desc(driverDelayWhatsAppAlerts.createdAt))
    .limit(Math.max(1, Math.min(limit, 200)));
}

export async function getDriverDelayWhatsAppAlertById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(driverDelayWhatsAppAlerts)
    .where(eq(driverDelayWhatsAppAlerts.id, id))
    .limit(1);
  return rows[0];
}

export async function createWhatsappInvoiceSendLog(data: {
  invoiceNumber: string;
  invoiceUrl?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  messageText: string;
  channel: "direct_link" | "file_share";
  status?: "initiated" | "opened" | "cancelled";
  adminId?: number | null;
}) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(whatsappInvoiceSendLogs).values({
    ...data,
    invoiceUrl: data.invoiceUrl ?? null,
    customerName: data.customerName ?? null,
    customerPhone: data.customerPhone ?? null,
    status: data.status ?? "initiated",
    adminId: data.adminId ?? null,
  });
  return Number(result[0].insertId);
}

export async function listWhatsappInvoiceSendLogs(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(whatsappInvoiceSendLogs)
    .orderBy(desc(whatsappInvoiceSendLogs.sentAt))
    .limit(Math.max(1, Math.min(limit, 500)));
}

export async function listWhatsappMessageTemplates() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(whatsappMessageTemplates)
    .orderBy(
      desc(whatsappMessageTemplates.isActive),
      desc(whatsappMessageTemplates.updatedAt)
    );
}

export async function createWhatsappMessageTemplate(data: {
  name: string;
  content: string;
  category: "late_delivery" | "reminder" | "general";
  isActive?: boolean;
  createdByAdminId: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(whatsappMessageTemplates).values({
    ...data,
    isActive: data.isActive ?? true,
  });
  return Number(result[0].insertId);
}

export async function updateWhatsappMessageTemplate(
  id: number,
  data: Partial<{
    name: string;
    content: string;
    category: "late_delivery" | "reminder" | "general";
    isActive: boolean;
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(whatsappMessageTemplates)
    .set(data)
    .where(eq(whatsappMessageTemplates.id, id));
}

export async function deleteWhatsappMessageTemplate(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .delete(whatsappMessageTemplates)
    .where(eq(whatsappMessageTemplates.id, id));
}

/** إحصاءات موثّقة يومياً لنواتج الإرسال خلال فترة زمنية محددة، بالتوقيت UTC. */
export async function getDailyDriverDelayAlertStats(days = 14) {
  const db = await getDb();
  if (!db) return [];
  const safeDays = Math.max(1, Math.min(days, 90));
  const since = new Date(Date.now() - (safeDays - 1) * 24 * 60 * 60 * 1000);
  since.setUTCHours(0, 0, 0, 0);
  const dayExpression = sql<string>`DATE(${driverDelayWhatsAppAlerts.createdAt})`;
  const rows = await db
    .select({
      day: dayExpression.as("day"),
      sent: sql<number>`SUM(CASE WHEN ${driverDelayWhatsAppAlerts.deliveryStatus} = 'sent' THEN 1 ELSE 0 END)`.as(
        "sent"
      ),
      failed:
        sql<number>`SUM(CASE WHEN ${driverDelayWhatsAppAlerts.deliveryStatus} = 'failed' THEN 1 ELSE 0 END)`.as(
          "failed"
        ),
      skipped:
        sql<number>`SUM(CASE WHEN ${driverDelayWhatsAppAlerts.deliveryStatus} = 'skipped' THEN 1 ELSE 0 END)`.as(
          "skipped"
        ),
      total: sql<number>`COUNT(*)`.as("total"),
    })
    .from(driverDelayWhatsAppAlerts)
    .where(gte(driverDelayWhatsAppAlerts.createdAt, since))
    .groupBy(dayExpression)
    .orderBy(dayExpression);
  return rows.map(row => {
    const sent = Number(row.sent ?? 0);
    const failed = Number(row.failed ?? 0);
    const skipped = Number(row.skipped ?? 0);
    const total = Number(row.total ?? 0);
    return {
      day: row.day,
      sent,
      failed,
      skipped,
      total,
      successRate: total ? Math.round((sent / total) * 1000) / 10 : 0,
    };
  });
}

/** متوسط زمن قبول الطلبات يومياً، محسوباً من الإنشاء إلى قبول المندوب. */
export async function getDailyDriverResponseStats(days = 14) {
  const db = await getDb();
  if (!db) return [];
  const safeDays = Math.max(1, Math.min(days, 90));
  const since = new Date(Date.now() - (safeDays - 1) * 24 * 60 * 60 * 1000);
  since.setUTCHours(0, 0, 0, 0);
  const dayExpression = sql<string>`DATE(${orders.acceptedAt})`;
  const rows = await db
    .select({
      day: dayExpression.as("day"),
      responseCount: sql<number>`COUNT(*)`.as("responseCount"),
      averageResponseMinutes:
        sql<number>`AVG(TIMESTAMPDIFF(SECOND, ${orders.createdAt}, ${orders.acceptedAt}) / 60)`.as(
          "averageResponseMinutes"
        ),
    })
    .from(orders)
    .where(and(isNotNull(orders.acceptedAt), gte(orders.acceptedAt, since)))
    .groupBy(dayExpression)
    .orderBy(dayExpression);
  return rows.map(row => ({
    day: row.day,
    responseCount: Number(row.responseCount ?? 0),
    averageResponseMinutes:
      Math.round(Number(row.averageResponseMinutes ?? 0) * 10) / 10,
  }));
}

/** توصيلات أُنشئت من نقطة البيع لمحطة محددة، بما فيها الطلبات التي تم تسليمها حديثاً. */
export async function listPosDeliveryOrders(terminalId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      saleId: posSales.id,
      orderId: orders.id,
      orderNumber: orders.orderNumber,
      total: posSales.total,
      status: orders.status,
      customerName: customers.name,
      driverName: drivers.name,
      driverPhone: drivers.phone,
      assignedAt: orders.acceptedAt,
      pickedUpAt: orders.pickedUpAt,
      deliveredAt: orders.deliveredAt,
      createdAt: posSales.createdAt,
    })
    .from(posSales)
    .innerJoin(orders, eq(posSales.orderId, orders.id))
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .leftJoin(drivers, eq(orders.driverId, drivers.id))
    .where(
      and(
        eq(posSales.terminalId, terminalId),
        eq(posSales.fulfillmentType, "delivery")
      )
    )
    .orderBy(desc(posSales.createdAt));
}

// ==================== أصناف المتجر الإلكتروني ====================

/** جميع الأصناف (للوحة الإدارة) مرتبة حسب sortOrder ثم الأحدث */
export async function getAllStoreProducts() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(storeProducts)
    .orderBy(storeProducts.sortOrder, desc(storeProducts.createdAt));
}

/** الأصناف المفعلة فقط (لبوابة العملاء) — قائمة عامة، لذلك تُحذف منها تكلفة الشراء. */
export async function getActiveStoreProducts() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(storeProducts)
    .where(eq(storeProducts.isActive, true))
    .orderBy(storeProducts.sortOrder, desc(storeProducts.createdAt));
  return rows.map(({ costPrice: _costPrice, unitConversions, ...product }) => ({
    ...product,
    unitConversions: withoutUnitCosts(unitConversions),
  }));
}

function withoutUnitCosts(unitConversions: string | null) {
  if (!unitConversions) return null;
  try {
    const parsed = JSON.parse(unitConversions) as Array<Record<string, unknown>>;
    return JSON.stringify(parsed.map(({ cost: _cost, ...conversion }) => conversion));
  } catch {
    return null;
  }
}

export async function getStoreProductById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(storeProducts)
    .where(eq(storeProducts.id, id))
    .limit(1);
  return rows[0];
}

/** يعيد تعارضاً تعريفياً واحداً للصنف، مع استثناء الصنف الجاري تعديله عند الحاجة. */
export async function findStoreProductIdentityConflict(input: {
  productCode?: string | null;
  barcode?: string | null;
  unitBarcodes?: string[] | null;
  excludeProductId?: number;
}) {
  const db = await getDb();
  if (!db) return undefined;
  const productCode = input.productCode?.trim();
  const barcode = input.barcode?.trim();
  const withoutCurrent = <T>(condition: T) =>
    input.excludeProductId
      ? and(condition as never, ne(storeProducts.id, input.excludeProductId))
      : condition;

  if (productCode) {
    const rows = await db
      .select({ id: storeProducts.id, name: storeProducts.name })
      .from(storeProducts)
      .where(
        withoutCurrent(eq(storeProducts.productCode, productCode)) as never
      )
      .limit(1);
    if (rows[0]) return { field: "productCode" as const, product: rows[0] };
  }
  if (barcode) {
    const rows = await db
      .select({ id: storeProducts.id, name: storeProducts.name })
      .from(storeProducts)
      .where(withoutCurrent(eq(storeProducts.barcode, barcode)) as never)
      .limit(1);
    if (rows[0]) return { field: "barcode" as const, product: rows[0] };
  }
  const unitBarcodes = new Set((input.unitBarcodes ?? []).map((value) => value.trim().toLocaleLowerCase()).filter(Boolean));
  if (unitBarcodes.size > 0) {
    const candidates = await db
      .select({ id: storeProducts.id, name: storeProducts.name, barcode: storeProducts.barcode, unitConversions: storeProducts.unitConversions })
      .from(storeProducts)
      .where(input.excludeProductId ? ne(storeProducts.id, input.excludeProductId) : undefined)
      .limit(10000);
    for (const candidate of candidates) {
      if (candidate.barcode && unitBarcodes.has(candidate.barcode.trim().toLocaleLowerCase())) {
        return { field: "unitBarcode" as const, product: candidate };
      }
      try {
        const conversions = candidate.unitConversions ? JSON.parse(candidate.unitConversions) as Array<{ barcode?: string }> : [];
        if (conversions.some((conversion) => conversion.barcode && unitBarcodes.has(conversion.barcode.trim().toLocaleLowerCase()))) {
          return { field: "unitBarcode" as const, product: candidate };
        }
      } catch {
        // تجاهل JSON القديم غير الصالح واستمر في فحص بقية الأصناف.
      }
    }
  }
  return undefined;
}

export async function createStoreProduct(data: InsertStoreProduct) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(storeProducts).values(data);
  return (result as unknown as [{ insertId: number }])[0].insertId;
}

export type BulkStoreProductImportRow = Pick<InsertStoreProduct,
  "name" | "nameEn" | "productCode" | "barcode" | "category" | "taxCategory" |
  "taxType" | "costPrice" | "price" | "stockQuantity" | "unitLabel" | "isActive"
> & Partial<Pick<InsertStoreProduct, "unitConversions">>;

/** استيراد أصناف Excel دفعة واحدة. الباركود هو مفتاح التحديث، مع تجنب تكرار الباركود/الرمز داخل الملف. */
export async function bulkImportStoreProducts(rows: BulkStoreProductImportRow[]) {
  const database = await getDb();
  if (!database) throw new Error("Database not available");
  const existing = await database.select().from(storeProducts);
  const categoryIds = new Map(
    (await database.select({ id: storeCategories.id, name: storeCategories.name }).from(storeCategories))
      .map(category => [category.name.trim(), category.id] as const)
  );
  const byBarcode = new Map(existing.filter(p => p.barcode).map(p => [p.barcode!.trim(), p]));
  const byProductCode = new Map(existing.filter(p => p.productCode).map(p => [p.productCode!.trim(), p]));
  const seenBarcodes = new Set<string>();
  const seenCodes = new Set<string>();
  let created = 0;
  let updated = 0;
  let skipped = 0;

  await database.transaction(async tx => {
    const pendingInserts: typeof rows = [];
    for (const row of rows) {
      const barcode = row.barcode?.trim() || null;
      const productCode = row.productCode?.trim() || null;
      if ((barcode && seenBarcodes.has(barcode)) || (productCode && seenCodes.has(productCode))) {
        skipped += 1;
        continue;
      }
      if (barcode) seenBarcodes.add(barcode);
      if (productCode) seenCodes.add(productCode);
      const current = (barcode && byBarcode.get(barcode)) || (productCode && byProductCode.get(productCode));
      const values = {
        name: row.name,
        nameEn: row.nameEn ?? null,
        productCode,
        barcode,
        category: row.category ?? null,
        categoryId: categoryIds.get(row.category?.trim() ?? "") ?? null,
        taxCategory: row.taxCategory ?? "vat",
        taxType: row.taxType ?? "inclusive",
        costPrice: row.costPrice ?? null,
        price: row.price,
        stockQuantity: row.stockQuantity ?? null,
        unitLabel: row.unitLabel ?? null,
        // الاستيراد يضيف الصنف إلى الإدارة فقط؛ النشر للمتجر قرار إداري صريح.
        isActive: row.isActive ?? false,
        ...(row.unitConversions === undefined ? {} : { unitConversions: row.unitConversions }),
      };
      if (current) {
        await tx.update(storeProducts).set(values).where(eq(storeProducts.id, current.id));
        updated += 1;
        byBarcode.set(barcode ?? "", { ...current, ...values });
        if (productCode) byProductCode.set(productCode, { ...current, ...values });
      } else {
        pendingInserts.push(values);
      }
    }
    for (let index = 0; index < pendingInserts.length; index += 250) {
      const chunk = pendingInserts.slice(index, index + 250);
      await tx.insert(storeProducts).values(chunk);
      created += chunk.length;
    }
  });
  return { created, updated, skipped, total: rows.length };
}

export async function updateStoreProduct(
  id: number,
  data: Partial<InsertStoreProduct>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(storeProducts).set(data).where(eq(storeProducts.id, id));
}

export type StoreProductSupplierInput = {
  supplierName: string;
  phone?: string | null;
  supplierCode?: string | null;
  notes?: string | null;
  isPrimary?: boolean;
};

/** موردو الصنف، مرتبون بالمورد الأساسي ثم الاسم. */
export async function getStoreProductSuppliers(productId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(storeProductSuppliers)
    .where(eq(storeProductSuppliers.productId, productId))
    .orderBy(
      desc(storeProductSuppliers.isPrimary),
      storeProductSuppliers.supplierName
    );
}

/** قائمة فريدة بالموردين المحفوظين في بطاقات الأصناف، مع رقم الهاتف المتاح. */
export async function listSavedStoreSuppliers() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({ supplierName: storeProductSuppliers.supplierName, phone: storeProductSuppliers.phone })
    .from(storeProductSuppliers)
    .orderBy(storeProductSuppliers.supplierName);
  const unique = new Map<string, { supplierName: string; phone: string | null }>();
  for (const row of rows) {
    const key = row.supplierName.trim().toLocaleLowerCase();
    if (!key) continue;
    const current = unique.get(key);
    if (!current || (!current.phone && row.phone)) {
      unique.set(key, { supplierName: row.supplierName, phone: row.phone });
    }
  }
  return Array.from(unique.values());
}

/** استبدال قائمة الموردين كاملة ضمن معاملة واحدة بعد حفظ الصنف. */
export async function replaceStoreProductSuppliers(
  productId: number,
  suppliers: StoreProductSupplierInput[]
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.transaction(async tx => {
    await tx
      .delete(storeProductSuppliers)
      .where(eq(storeProductSuppliers.productId, productId));
    if (suppliers.length > 0) {
      await tx.insert(storeProductSuppliers).values(
        suppliers.map((supplier, index) => ({
          productId,
          supplierName: supplier.supplierName,
          phone: supplier.phone ?? null,
          supplierCode: supplier.supplierCode ?? null,
          notes: supplier.notes ?? null,
          isPrimary: index === 0 ? true : Boolean(supplier.isPrimary),
        }))
      );
    }
  });
}

export type StoreProductCompositeItemInput = {
  componentProductId: number;
  unitLabel?: string | null;
  quantity: number;
  unitCost: number;
};

/** عناصر صنف يعتمد على مواد خام، مرتبة وفق تسلسل العرض، مع بيانات قراءة المادة المرجعية. */
export async function getStoreProductCompositeItems(productId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: storeProductCompositeItems.id,
      productId: storeProductCompositeItems.productId,
      componentProductId: storeProductCompositeItems.componentProductId,
      unitLabel: storeProductCompositeItems.unitLabel,
      quantity: storeProductCompositeItems.quantity,
      unitCost: storeProductCompositeItems.unitCost,
      sortOrder: storeProductCompositeItems.sortOrder,
      componentName: storeProducts.name,
      componentProductCode: storeProducts.productCode,
      componentUnitLabel: storeProducts.unitLabel,
      componentCostPrice: storeProducts.costPrice,
      componentStockQuantity: storeProducts.stockQuantity,
    })
    .from(storeProductCompositeItems)
    .innerJoin(
      storeProducts,
      eq(storeProductCompositeItems.componentProductId, storeProducts.id)
    )
    .where(eq(storeProductCompositeItems.productId, productId))
    .orderBy(
      storeProductCompositeItems.sortOrder,
      storeProductCompositeItems.id
    );
}

/** استبدال مواد الصنف كاملةً بعد حفظ صنف تجميعي أو تصنيعي ضمن معاملة واحدة. */
export async function replaceStoreProductCompositeItems(
  productId: number,
  items: StoreProductCompositeItemInput[]
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.transaction(async tx => {
    await tx
      .delete(storeProductCompositeItems)
      .where(eq(storeProductCompositeItems.productId, productId));
    if (items.length > 0) {
      await tx.insert(storeProductCompositeItems).values(
        items.map((item, index) => ({
          productId,
          componentProductId: item.componentProductId,
          unitLabel: item.unitLabel?.trim() || null,
          quantity: String(item.quantity),
          unitCost: String(item.unitCost),
          sortOrder: index,
        }))
      );
    }
  });
}

/** التحقق من وجود جميع الأصناف المكوّنة للتجميعة. */
export async function getStoreProductsByIds(ids: number[]) {
  const db = await getDb();
  const uniqueIds = Array.from(new Set(ids));
  if (!db || uniqueIds.length === 0) return [];
  return db.select()
    .from(storeProducts)
    .where(inArray(storeProducts.id, uniqueIds));
}

/** تحديث الأسماء الإنجليزية بعد اجتياز الترجمة والتحقق من النتيجة. */
export async function updateStoreProductStockDetails(
  rows: Array<{ id: number; reorderPoint?: number | null; expiryDate?: string | null }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const changes = rows.filter(row => row.reorderPoint !== undefined || row.expiryDate !== undefined);
  await db.transaction(async tx => {
    for (const { id, reorderPoint, expiryDate } of changes) {
      await tx.update(storeProducts).set({ reorderPoint, expiryDate }).where(eq(storeProducts.id, id));
    }
  });
  return changes.length;
}

export async function updateStoreProductEnglishNames(updates: Array<{ id: number; nameEn: string }>) {
  const db = await getDb();
  if (!db || updates.length === 0) return 0;
  await db.transaction(async (tx) => {
    for (const update of updates) {
      await tx.update(storeProducts)
        .set({ nameEn: update.nameEn.trim() })
        .where(eq(storeProducts.id, update.id));
    }
  });
  return updates.length;
}

export async function deleteStoreProduct(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.transaction(async tx => {
    await tx
      .delete(storeProductSuppliers)
      .where(eq(storeProductSuppliers.productId, id));
    await tx
      .delete(storeProductCompositeItems)
      .where(eq(storeProductCompositeItems.productId, id));
    await tx
      .delete(storeProductCompositeItems)
      .where(eq(storeProductCompositeItems.componentProductId, id));
    await tx.delete(storeProducts).where(eq(storeProducts.id, id));
  });
}

/** خصم المخزون لأصناف طلب متجر مع تسجيل حركة بيع لكل صنف ذي رصيد محدود. */
export async function decrementStoreStock(
  items: { productId: number; qty: number; unitFactor?: number; unitLabel?: string | null }[],
  reference?: { referenceType?: string; referenceId?: number },
  options?: { allowNegative?: boolean; performedByAdminId?: number }
) {
  const db = await getDb();
  if (!db) return;
  await db.transaction(async tx => {
    for (const item of items) {
      if (!item.productId || item.qty <= 0) continue;
      const [product] = await tx
        .select({
          id: storeProducts.id,
          stockQuantity: storeProducts.stockQuantity,
        })
        .from(storeProducts)
        .where(eq(storeProducts.id, item.productId))
        .limit(1);
      if (!product || product.stockQuantity == null) continue;

      const unitFactor = Number.isFinite(item.unitFactor) && (item.unitFactor ?? 1) > 0
        ? item.unitFactor ?? 1
        : 1;
      const requestedBaseQuantity = item.qty * unitFactor;
      const quantityBefore = product.stockQuantity;
      const soldQuantity = options?.allowNegative
        ? requestedBaseQuantity
        : Math.min(requestedBaseQuantity, quantityBefore);
      if (soldQuantity <= 0) continue;
      const quantityAfter = Number((quantityBefore - soldQuantity).toFixed(3));
      await tx
        .update(storeProducts)
        .set({ stockQuantity: quantityAfter })
        .where(eq(storeProducts.id, item.productId));
      await tx.insert(inventoryMovements).values({
        productId: item.productId,
        movementType: "sale",
        quantity: -soldQuantity,
        quantityBefore,
        quantityAfter,
        referenceType: reference?.referenceType ?? "store_order",
        referenceId: reference?.referenceId ?? null,
        note: item.unitLabel
          ? `خصم تلقائي عند إنشاء طلب متجر — ${item.qty} ${item.unitLabel} × ${unitFactor}`
          : "خصم تلقائي عند إنشاء طلب متجر",
        performedByAdminId: options?.performedByAdminId ?? null,
      });
    }
  });
  await ensureLowStockPurchaseOrders();
}
/** زيادة عداد المباع من كمية العرض (فقط للأصناف ذات saleQuantity محددة، مع سقف عند الكمية المحددة) */
export async function incrementSaleSoldCount(
  items: { productId: number; qty: number }[]
) {
  const db = await getDb();
  if (!db) return;
  for (const item of items) {
    if (!item.productId || item.qty <= 0) continue;
    await db
      .update(storeProducts)
      .set({
        saleSoldCount: sql`LEAST(COALESCE(${storeProducts.saleSoldCount}, 0) + ${item.qty}, COALESCE(${storeProducts.saleQuantity}, 0))`,
      })
      .where(
        and(
          eq(storeProducts.id, item.productId),
          isNotNull(storeProducts.saleQuantity)
        )
      );
  }
}

// ==================== إدارة المخزون ====================

export type InventoryMovementType =
  | "opening"
  | "purchase"
  | "sale"
  | "adjustment_in"
  | "adjustment_out"
  | "stock_count"
  | "return";

type InventoryMovementRecord = {
  productId: number;
  movementType: InventoryMovementType;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  referenceType?: string | null;
  referenceId?: number | null;
  note?: string | null;
  performedByAdminId?: number | null;
};

/** إضافة سجل تدقيق فقط؛ تحديث رصيد الصنف يتم صراحة في الدوال التي تستدعيه. */
export async function addInventoryMovement(data: InventoryMovementRecord) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(inventoryMovements).values({
    ...data,
    referenceType: data.referenceType ?? null,
    referenceId: data.referenceId ?? null,
    note: data.note ?? null,
    performedByAdminId: data.performedByAdminId ?? null,
  });
  return (result as unknown as [{ insertId: number }])[0].insertId;
}

/** ملخص الأصناف مع آخر حركة مسجلة، ويُبقي NULL دالاً على مخزون غير محدود. */
export async function getInventorySummary() {
  const db = await getDb();
  if (!db) return [];
  const [products, movements] = await Promise.all([
    db
      .select()
      .from(storeProducts)
      .orderBy(storeProducts.sortOrder, desc(storeProducts.createdAt)),
    db
      .select({
        productId: inventoryMovements.productId,
        movementType: inventoryMovements.movementType,
        quantity: inventoryMovements.quantity,
        quantityAfter: inventoryMovements.quantityAfter,
        createdAt: inventoryMovements.createdAt,
      })
      .from(inventoryMovements)
      .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id)),
  ]);
  const latestByProduct = new Map<number, (typeof movements)[number]>();
  for (const movement of movements) {
    if (!latestByProduct.has(movement.productId))
      latestByProduct.set(movement.productId, movement);
  }
  return products.map(product => ({
    ...product,
    isTracked: product.stockQuantity != null,
    lastMovement: latestByProduct.get(product.id) ?? null,
  }));
}

export async function getInventoryMovements(filters?: {
  productId?: number;
  movementType?: InventoryMovementType;
  from?: Date;
  to?: Date;
  limit?: number;
}) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters?.productId)
    conditions.push(eq(inventoryMovements.productId, filters.productId));
  if (filters?.movementType)
    conditions.push(eq(inventoryMovements.movementType, filters.movementType));
  if (filters?.from)
    conditions.push(gte(inventoryMovements.createdAt, filters.from));
  if (filters?.to)
    conditions.push(lte(inventoryMovements.createdAt, filters.to));
  const query = db
    .select({
      id: inventoryMovements.id,
      productId: inventoryMovements.productId,
      productName: storeProducts.name,
      productBarcode: storeProducts.barcode,
      movementType: inventoryMovements.movementType,
      quantity: inventoryMovements.quantity,
      quantityBefore: inventoryMovements.quantityBefore,
      quantityAfter: inventoryMovements.quantityAfter,
      referenceType: inventoryMovements.referenceType,
      referenceId: inventoryMovements.referenceId,
      note: inventoryMovements.note,
      performedByAdminId: inventoryMovements.performedByAdminId,
      createdAt: inventoryMovements.createdAt,
    })
    .from(inventoryMovements)
    .leftJoin(storeProducts, eq(inventoryMovements.productId, storeProducts.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id));
  return filters?.limit ? query.limit(filters.limit) : query;
}

/** تغييرات الرصيد التي نفذتها أنظمة خارجية عبر REST API. */
export async function getExternalInventoryAudit(filters?: { search?: string; from?: Date; to?: Date; limit?: number }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [or(eq(inventoryMovements.referenceType, "external_inventory_sync"), eq(inventoryMovements.referenceType, "external_inventory_adjust"))];
  if (filters?.from) conditions.push(gte(inventoryMovements.createdAt, filters.from));
  if (filters?.to) conditions.push(lte(inventoryMovements.createdAt, filters.to));
  if (filters?.search?.trim()) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(or(like(storeProducts.name, term), like(storeProducts.productCode, term), like(storeProducts.barcode, term), like(inventoryMovements.note, term)));
  }
  const query = db.select({ id: inventoryMovements.id, productId: inventoryMovements.productId, productName: storeProducts.name, productCode: storeProducts.productCode, barcode: storeProducts.barcode, movementType: inventoryMovements.movementType, quantity: inventoryMovements.quantity, quantityBefore: inventoryMovements.quantityBefore, quantityAfter: inventoryMovements.quantityAfter, referenceType: inventoryMovements.referenceType, referenceId: inventoryMovements.referenceId, note: inventoryMovements.note, createdAt: inventoryMovements.createdAt }).from(inventoryMovements).leftJoin(storeProducts, eq(inventoryMovements.productId, storeProducts.id)).where(and(...conditions)).orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id));
  return filters?.limit ? query.limit(filters.limit) : query;
}

/** مبيعات POS التي دفعت رصيد الصنف إلى قيمة سالبة، مع الموظف المنفذ. */
export async function getNegativeStockSales(filters?: { limit?: number; from?: Date; to?: Date }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [
    eq(inventoryMovements.movementType, "sale" as const),
    lt(inventoryMovements.quantityAfter, 0),
  ];
  if (filters?.from) conditions.push(gte(inventoryMovements.createdAt, filters.from));
  if (filters?.to) conditions.push(lte(inventoryMovements.createdAt, filters.to));
  const query = db
    .select({
      id: inventoryMovements.id,
      productId: inventoryMovements.productId,
      productName: storeProducts.name,
      productCode: storeProducts.productCode,
      barcode: storeProducts.barcode,
      quantity: inventoryMovements.quantity,
      quantityBefore: inventoryMovements.quantityBefore,
      quantityAfter: inventoryMovements.quantityAfter,
      referenceId: inventoryMovements.referenceId,
      referenceType: inventoryMovements.referenceType,
      note: inventoryMovements.note,
      performedByAdminId: inventoryMovements.performedByAdminId,
      employeeName: admins.name,
      employeeUsername: admins.username,
      createdAt: inventoryMovements.createdAt,
    })
    .from(inventoryMovements)
    .leftJoin(storeProducts, eq(inventoryMovements.productId, storeProducts.id))
    .leftJoin(admins, eq(inventoryMovements.performedByAdminId, admins.id))
    .where(and(...conditions))
    .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id));
  return filters?.limit ? query.limit(filters.limit) : query;
}

/** تسوية فرق موجب أو سالب، مع منع نزول الرصيد دون الصفر. */
export async function adjustStoreStock(data: {
  productId: number;
  quantityChange: number;
  note?: string | null;
  adminId?: number | null;
  referenceType?: string | null;
}) {
  if (!Number.isInteger(data.quantityChange) || data.quantityChange === 0) {
    throw new Error("يجب أن تكون كمية التسوية عدداً صحيحاً غير صفري");
  }
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.transaction(async tx => {
    const [product] = await tx
      .select({
        id: storeProducts.id,
        stockQuantity: storeProducts.stockQuantity,
      })
      .from(storeProducts)
      .where(eq(storeProducts.id, data.productId))
      .limit(1);
    if (!product) throw new Error("الصنف غير موجود");
    if (product.stockQuantity == null)
      throw new Error("يجب تحديد رصيد للصنف قبل إجراء تسوية");
    const quantityBefore = product.stockQuantity;
    const quantityAfter = Math.max(0, quantityBefore + data.quantityChange);
    const actualChange = quantityAfter - quantityBefore;
    if (actualChange === 0)
      throw new Error("لا يمكن خصم كمية أكبر من الرصيد الحالي");
    await tx
      .update(storeProducts)
      .set({ stockQuantity: quantityAfter })
      .where(eq(storeProducts.id, data.productId));
    const result = await tx.insert(inventoryMovements).values({
      productId: data.productId,
      movementType: actualChange > 0 ? "adjustment_in" : "adjustment_out",
      quantity: actualChange,
      quantityBefore,
      quantityAfter,
      referenceType: data.referenceType ?? "manual_adjustment",
      note: data.note ?? null,
      performedByAdminId: data.adminId ?? null,
    });
    return {
      movementId: (result as unknown as [{ insertId: number }])[0].insertId,
      quantityBefore,
      quantityAfter,
      quantityChange: actualChange,
    };
  });
  await ensureLowStockPurchaseOrders(data.adminId);
  return result;
}

/** اعتماد كمية فعلية بعد الجرد مع حفظ الفرق في سجل تدقيق واضح. */
export async function setInventoryCount(data: {
  productId: number;
  countedQuantity: number;
  note?: string | null;
  adminId?: number | null;
  referenceType?: string | null;
}) {
  if (!Number.isInteger(data.countedQuantity) || data.countedQuantity < 0) {
    throw new Error("كمية الجرد يجب أن تكون عدداً صحيحاً صفرياً أو موجباً");
  }
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.transaction(async tx => {
    const [product] = await tx
      .select({
        id: storeProducts.id,
        stockQuantity: storeProducts.stockQuantity,
      })
      .from(storeProducts)
      .where(eq(storeProducts.id, data.productId))
      .limit(1);
    if (!product) throw new Error("الصنف غير موجود");
    const quantityBefore = product.stockQuantity ?? 0;
    const quantityAfter = data.countedQuantity;
    const quantityChange = quantityAfter - quantityBefore;
    await tx
      .update(storeProducts)
      .set({ stockQuantity: quantityAfter })
      .where(eq(storeProducts.id, data.productId));
    const result = await tx.insert(inventoryMovements).values({
      productId: data.productId,
      movementType: "stock_count",
      quantity: quantityChange,
      quantityBefore,
      quantityAfter,
      referenceType: data.referenceType ?? "stock_count",
      note: data.note ?? null,
      performedByAdminId: data.adminId ?? null,
    });
    return {
      movementId: (result as unknown as [{ insertId: number }])[0].insertId,
      quantityBefore,
      quantityAfter,
      quantityChange,
    };
  });
  await ensureLowStockPurchaseOrders(data.adminId);
  return result;
}

/**
 * تطبيق عدة نتائج جرد في معاملة واحدة؛ لا يُحدَّث أي رصيد إن وُجد صف غير صالح.
 * يُستخدم لاستيراد Excel بعد أن يراجع المدير المعاينة في الواجهة.
 */
export async function applyInventoryCounts(data: {
  items: { productId: number; countedQuantity: number; note?: string | null }[];
  adminId?: number | null;
}) {
  if (data.items.length === 0)
    throw new Error("يجب توفير صف جرد واحد على الأقل");
  if (data.items.length > 500)
    throw new Error("الحد الأقصى للاستيراد هو 500 صف");
  const productIds = data.items.map(item => item.productId);
  if (new Set(productIds).size !== productIds.length) {
    throw new Error("لا يمكن تكرار الصنف أكثر من مرة في نفس الاستيراد");
  }
  for (const item of data.items) {
    if (!Number.isInteger(item.countedQuantity) || item.countedQuantity < 0) {
      throw new Error(
        "كمية الجرد في جميع الصفوف يجب أن تكون عدداً صحيحاً صفرياً أو موجباً"
      );
    }
  }

  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.transaction(async tx => {
    const products = await tx
      .select({
        id: storeProducts.id,
        name: storeProducts.name,
        stockQuantity: storeProducts.stockQuantity,
      })
      .from(storeProducts)
      .where(inArray(storeProducts.id, productIds));
    const productsById = new Map(
      products.map(product => [product.id, product])
    );
    const missing = productIds.find(id => !productsById.has(id));
    if (missing != null) throw new Error("أحد أصناف الاستيراد لم يعد موجوداً");

    const applied: {
      productId: number;
      productName: string;
      quantityBefore: number;
      quantityAfter: number;
      quantityChange: number;
    }[] = [];
    for (const item of data.items) {
      const product = productsById.get(item.productId)!;
      const quantityBefore = product.stockQuantity ?? 0;
      const quantityAfter = item.countedQuantity;
      const quantityChange = quantityAfter - quantityBefore;
      await tx
        .update(storeProducts)
        .set({ stockQuantity: quantityAfter })
        .where(eq(storeProducts.id, item.productId));
      await tx.insert(inventoryMovements).values({
        productId: item.productId,
        movementType: "stock_count",
        quantity: quantityChange,
        quantityBefore,
        quantityAfter,
        referenceType: "excel_import",
        note: item.note?.trim() || "استيراد جرد من Excel",
        performedByAdminId: data.adminId ?? null,
      });
      applied.push({
        productId: item.productId,
        productName: product.name,
        quantityBefore,
        quantityAfter,
        quantityChange,
      });
    }
    return { applied };
  });
  await ensureLowStockPurchaseOrders(data.adminId);
  return result;
}

type PurchaseOrderInput = {
  supplierName?: string | null;
  supplierPhone?: string | null;
  source?: "manual" | "low_stock";
  notes?: string | null;
  createdByAdminId?: number | null;
  items: { productId: number; quantity: number; purchaseUnitLabel?: string | null; unitCost?: string | null }[];
};

/** إنشاء أمر توريد بمستند مستقل وبنود تحمل لقطة من أسماء الأصناف. */
export async function createPurchaseOrder(data: PurchaseOrderInput) {
  if (data.items.length === 0)
    throw new Error("يجب إضافة صنف واحد على الأقل لأمر التوريد");
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const ids = Array.from(new Set(data.items.map(item => item.productId)));
  const products = await db
    .select({ id: storeProducts.id, name: storeProducts.name, purchaseUnitLabel: storeProducts.purchaseUnitLabel, unitLabel: storeProducts.unitLabel })
    .from(storeProducts)
    .where(inArray(storeProducts.id, ids));
  const productsById = new Map(products.map(product => [product.id, product]));
  for (const item of data.items) {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity <= 0 ||
      !productsById.has(item.productId)
    ) {
      throw new Error("تحتوي بنود التوريد على صنف أو كمية غير صالحة");
    }
  }
  const totalQuantity = data.items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
  const reference = `PO-${Date.now().toString().slice(-8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  return db.transaction(async tx => {
    const result = await tx.insert(purchaseOrders).values({
      reference,
      supplierName: data.supplierName?.trim() || null,
      supplierPhone: data.supplierPhone?.trim() || null,
      source: data.source ?? "manual",
      notes: data.notes?.trim() || null,
      totalQuantity,
      createdByAdminId: data.createdByAdminId ?? null,
    });
    const id = (result as unknown as [{ insertId: number }])[0].insertId;
    await tx.insert(purchaseOrderItems).values(
      data.items.map(item => ({
        purchaseOrderId: id,
        productId: item.productId,
        productName: productsById.get(item.productId)!.name,
        quantity: item.quantity,
        purchaseUnitLabel: item.purchaseUnitLabel?.trim() || productsById.get(item.productId)!.purchaseUnitLabel || productsById.get(item.productId)!.unitLabel || null,
        unitCost: item.unitCost ?? null,
      }))
    );
    return {
      id,
      reference,
      items: data.items.map(item => ({
        productId: item.productId,
        productName: productsById.get(item.productId)!.name,
        quantity: item.quantity,
        purchaseUnitLabel: item.purchaseUnitLabel?.trim() || productsById.get(item.productId)!.purchaseUnitLabel || productsById.get(item.productId)!.unitLabel || null,
        unitCost: item.unitCost ?? null,
      })),
    };
  });
}

/** قائمة أوامر التوريد وبنودها، مرتبة من الأحدث للأقدم. */
export async function getPurchaseOrders() {
  const db = await getDb();
  if (!db) return [];
  const [ordersRows, itemRows] = await Promise.all([
    db.select().from(purchaseOrders).orderBy(desc(purchaseOrders.createdAt)),
    db
      .select()
      .from(purchaseOrderItems)
      .orderBy(purchaseOrderItems.purchaseOrderId),
  ]);
  const itemsByOrder = new Map<number, (typeof itemRows)[number][]>();
  for (const item of itemRows) {
    const items = itemsByOrder.get(item.purchaseOrderId) ?? [];
    items.push(item);
    itemsByOrder.set(item.purchaseOrderId, items);
  }
  return ordersRows.map(order => ({
    ...order,
    items: itemsByOrder.get(order.id) ?? [],
  }));
}

/** أصناف وصلت إلى حد إعادة الطلب، مع المورد الأساسي، لتعبئة طلب شراء جديد تلقائياً. */
export async function getLowStockPurchaseSuggestions() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      productId: storeProducts.id,
      productName: storeProducts.name,
      stockQuantity: storeProducts.stockQuantity,
      reorderPoint: storeProducts.reorderPoint,
      reorderQuantity: storeProducts.reorderQuantity,
      unitCost: storeProducts.costPrice,
      supplierName: storeProductSuppliers.supplierName,
      supplierPhone: storeProductSuppliers.phone,
      supplierIsPrimary: storeProductSuppliers.isPrimary,
      purchaseUnitLabel: storeProducts.purchaseUnitLabel,
      unitLabel: storeProducts.unitLabel,
    })
    .from(storeProducts)
    .leftJoin(storeProductSuppliers, eq(storeProductSuppliers.productId, storeProducts.id))
    .where(and(eq(storeProducts.isActive, true), isNotNull(storeProducts.reorderPoint), lte(storeProducts.stockQuantity, storeProducts.reorderPoint)));
  const byProduct = new Map<number, (typeof rows)[number]>();
  for (const row of rows) {
    const existing = byProduct.get(row.productId);
    if (!existing || row.supplierIsPrimary) byProduct.set(row.productId, row);
  }
  return Array.from(byProduct.values()).map(row => ({
    ...row,
    suggestedQuantity: row.reorderQuantity ?? Math.max(1, Number(row.reorderPoint ?? 0) * 2 - Number(row.stockQuantity ?? 0)),
    suggestedUnitLabel: row.purchaseUnitLabel || row.unitLabel || null,
  }));
}

/** إنشاء طلبات إعادة توريد تلقائياً، مجمعة حسب المورد الأساسي، دون تكرار طلب مفتوح للصنف. */
export async function ensureLowStockPurchaseOrders(adminId?: number | null) {
  const db = await getDb();
  const emptyResult = { enabled: false, created: [] as { id: number; reference: string; supplierName: string }[], skipped: 0 };
  if (!db) return emptyResult;
  if (!(await getAutoPurchaseOrdersEnabled())) return emptyResult;
  const [suggestions, openOrders, openItems] = await Promise.all([
    getLowStockPurchaseSuggestions(),
    db.select({ id: purchaseOrders.id, status: purchaseOrders.status }).from(purchaseOrders).where(inArray(purchaseOrders.status, ["draft", "sent", "confirmed", "partially_received"])),
    db.select({ purchaseOrderId: purchaseOrderItems.purchaseOrderId, productId: purchaseOrderItems.productId }).from(purchaseOrderItems),
  ]);
  const openOrderIds = new Set(openOrders.map(order => order.id));
  const alreadyRequested = new Set(openItems.filter(item => openOrderIds.has(item.purchaseOrderId)).map(item => item.productId));
  const groups = new Map<string, { supplierName: string; supplierPhone: string | null; items: { productId: number; quantity: number; purchaseUnitLabel: string | null; unitCost: string | null }[] }>();
  let skipped = 0;
  for (const item of suggestions) {
    if (alreadyRequested.has(item.productId) || !item.supplierName?.trim()) {
      skipped += 1;
      continue;
    }
    const supplierName = item.supplierName.trim();
    const supplierPhone = item.supplierPhone?.trim() || null;
    const key = `${supplierName.toLocaleLowerCase()}|${supplierPhone ?? ""}`;
    const group = groups.get(key) ?? { supplierName, supplierPhone, items: [] };
    group.items.push({ productId: item.productId, quantity: item.suggestedQuantity, purchaseUnitLabel: item.suggestedUnitLabel, unitCost: item.unitCost ? String(item.unitCost) : null });
    groups.set(key, group);
  }
  const created: { id: number; reference: string; supplierName: string }[] = [];
  for (const group of Array.from(groups.values())) {
    const order = await createPurchaseOrder({ supplierName: group.supplierName, supplierPhone: group.supplierPhone, source: "low_stock", notes: "تم الإنشاء تلقائياً عند بلوغ حد إعادة الطلب", createdByAdminId: adminId ?? null, items: group.items });
    created.push({ id: order.id, reference: order.reference, supplierName: group.supplierName });
  }
  return { enabled: true, created, skipped };
}

export async function updatePurchaseOrderCommunication(id: number, status: "sent" | "failed" | "skipped") {
  const db = await getDb();
  if (!db) return;
  await db.update(purchaseOrders).set({ whatsappStatus: status, ...(status === "sent" ? { status: "sent" as const, sentAt: new Date() } : {}) }).where(eq(purchaseOrders.id, id));
}

export async function updatePurchaseInvoiceWhatsApp(id: number, status: "sent" | "failed" | "skipped", error?: string | null) {
  const db = await getDb();
  if (!db) return;
  await db.update(purchaseOrders).set({ invoiceWhatsappStatus: status, invoiceWhatsappLastError: error?.slice(0, 500) || null }).where(eq(purchaseOrders.id, id));
}

export async function getPurchaseOrderById(id: number) {
  const orders = await getPurchaseOrders();
  return orders.find(order => order.id === id) ?? null;
}

/** استلام كميات محددة لكل بند، مع تحديث الرصيد وحركة الشراء بشكل ذري. */
export async function receivePurchaseOrder(
  id: number,
  adminId?: number | null,
  requestedItems?: { itemId: number; quantity: number }[]
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.transaction(async tx => {
    const [order] = await tx
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, id))
      .limit(1);
    if (!order) throw new Error("أمر التوريد غير موجود");
    if (!["draft", "sent", "confirmed", "partially_received"].includes(order.status))
      throw new Error("لا يمكن استلام أمر توريد تم استلامه أو إلغاؤه");
    const items = await tx
      .select()
      .from(purchaseOrderItems)
      .where(eq(purchaseOrderItems.purchaseOrderId, id));
    if (items.length === 0) throw new Error("لا يحتوي أمر التوريد على بنود");
    const requested = new Map((requestedItems ?? items.map(item => ({ itemId: item.id, quantity: item.quantity - item.receivedQuantity }))).map(item => [item.itemId, item.quantity]));
    if (requested.size !== (requestedItems ?? items).length) throw new Error("لا يمكن تكرار بند الاستلام");
    const selected = items.map(item => ({ item, quantity: requested.get(item.id) ?? 0 })).filter(row => row.quantity > 0);
    if (selected.length === 0) throw new Error("أدخل كمية مستلمة لبند واحد على الأقل");
    for (const { item, quantity } of selected) {
      const remaining = item.quantity - item.receivedQuantity;
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > remaining) throw new Error(`كمية الاستلام للصنف ${item.productName} تتجاوز الكمية المتبقية`);
      const [product] = await tx
        .select({
          id: storeProducts.id,
          stockQuantity: storeProducts.stockQuantity,
        })
        .from(storeProducts)
        .where(eq(storeProducts.id, item.productId))
        .limit(1);
      if (!product)
        throw new Error(
          `الصنف المرتبط بالتوريد غير موجود: ${item.productName}`
        );
      const quantityBefore = product.stockQuantity ?? 0;
      const quantityAfter = Number((quantityBefore + quantity).toFixed(3));
      await tx
        .update(storeProducts)
        .set({ stockQuantity: quantityAfter })
        .where(eq(storeProducts.id, item.productId));
      await tx.insert(inventoryMovements).values({
        productId: item.productId,
        movementType: "purchase",
        quantity,
        quantityBefore,
        quantityAfter,
        referenceType: "purchase_order",
        referenceId: id,
        note: `استلام التوريد ${order.reference}`,
        performedByAdminId: adminId ?? null,
      });
      await tx
        .update(purchaseOrderItems)
        .set({ receivedQuantity: item.receivedQuantity + quantity })
        .where(eq(purchaseOrderItems.id, item.id));
    }
    const updatedItems = await tx.select().from(purchaseOrderItems).where(eq(purchaseOrderItems.purchaseOrderId, id));
    const fullyReceived = updatedItems.every(item => item.receivedQuantity >= item.quantity);
    await tx
      .update(purchaseOrders)
      .set({ status: fullyReceived ? "received" : "partially_received", ...(fullyReceived ? { receivedAt: new Date() } : {}) })
      .where(eq(purchaseOrders.id, id));
    return { success: true, receivedItems: selected.length, fullyReceived };
  });
}

/** يحول الطلب المكتمل إلى مرجع فاتورة مشتريات مرة واحدة فقط. */
export async function convertPurchaseOrderToInvoice(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db.transaction(async tx => {
    const [order] = await tx.select().from(purchaseOrders).where(eq(purchaseOrders.id, id)).limit(1);
    if (!order) throw new Error("أمر التوريد غير موجود");
    if (order.status !== "received") throw new Error("يجب استلام جميع بنود الطلب قبل تحويله إلى فاتورة");
    if (order.invoiceNumber) return { success: true, invoiceNumber: order.invoiceNumber, alreadyConverted: true };
    const invoiceNumber = `PINV-${Date.now().toString().slice(-8)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    await tx.update(purchaseOrders).set({ invoiceNumber, invoiceConvertedAt: new Date() }).where(eq(purchaseOrders.id, id));
    return { success: true, invoiceNumber, alreadyConverted: false };
  });
}

export async function setPurchaseOrderInvoicePdfUrl(id: number, url: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(purchaseOrders).set({ invoicePdfUrl: url }).where(eq(purchaseOrders.id, id));
}

/** تأكيد طلب أرسله النظام للمورد قبل تحويله إلى مستلم. */
export async function confirmPurchaseOrder(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [order] = await db.select({ id: purchaseOrders.id, status: purchaseOrders.status }).from(purchaseOrders).where(eq(purchaseOrders.id, id)).limit(1);
  if (!order) throw new Error("أمر التوريد غير موجود");
  if (!["draft", "sent"].includes(order.status)) throw new Error("لا يمكن تأكيد هذا الطلب في مرحلته الحالية");
  await db.update(purchaseOrders).set({ status: "confirmed" }).where(eq(purchaseOrders.id, id));
  return { success: true };
}

/** إلغاء مسودة توريد لا تؤثر في الرصيد بعد استلامها. */
export async function cancelPurchaseOrder(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [order] = await db
    .select()
    .from(purchaseOrders)
    .where(eq(purchaseOrders.id, id))
    .limit(1);
  if (!order) throw new Error("أمر التوريد غير موجود");
  if (order.status !== "draft")
    throw new Error("لا يمكن إلغاء أمر توريد تم استلامه أو إلغاؤه");
  await db
    .update(purchaseOrders)
    .set({ status: "cancelled" })
    .where(eq(purchaseOrders.id, id));
  return { success: true };
}

/** إحصاءات طلبات الشراء حسب المرحلة والمورد للفترة المحددة. */
export async function getPurchaseOrderReport(from?: Date | null, to?: Date | null) {
  const db = await getDb();
  if (!db) return { totals: { all: 0, draft: 0, sent: 0, confirmed: 0, partiallyReceived: 0, received: 0, cancelled: 0, quantity: 0, value: 0 }, suppliers: [] };
  const conditions = [] as any[];
  if (from) conditions.push(gte(purchaseOrders.createdAt, from));
  if (to) conditions.push(lte(purchaseOrders.createdAt, to));
  const ordersRows = await db.select().from(purchaseOrders).where(conditions.length ? and(...conditions) : undefined);
  const ids = ordersRows.map(order => order.id);
  const itemRows = ids.length ? await db.select().from(purchaseOrderItems).where(inArray(purchaseOrderItems.purchaseOrderId, ids)) : [];
  const valueByOrder = new Map<number, number>();
  for (const item of itemRows) valueByOrder.set(item.purchaseOrderId, (valueByOrder.get(item.purchaseOrderId) ?? 0) + Number(item.unitCost ?? 0) * item.quantity);
  const totals = { all: ordersRows.length, draft: 0, sent: 0, confirmed: 0, partiallyReceived: 0, received: 0, cancelled: 0, quantity: ordersRows.reduce((sum, order) => sum + order.totalQuantity, 0), value: 0 };
  const suppliers = new Map<string, { supplierName: string; orders: number; quantity: number; value: number }>();
  for (const order of ordersRows) {
    if (order.status === "partially_received") totals.partiallyReceived += 1;
    else totals[order.status] += 1;
    totals.value += valueByOrder.get(order.id) ?? 0;
    const key = order.supplierName || "غير محدد";
    const row = suppliers.get(key) ?? { supplierName: key, orders: 0, quantity: 0, value: 0 };
    row.orders += 1; row.quantity += order.totalQuantity; row.value += valueByOrder.get(order.id) ?? 0; suppliers.set(key, row);
  }
  return { totals, suppliers: Array.from(suppliers.values()).sort((a, b) => b.value - a.value) };
}

/** تقرير مبيعات المتجر: تجميع storeItems من الطلبات (غير الملغاة) ضمن نطاق زمني اختياري */
export async function getStoreSalesReport(from: Date | null, to: Date | null) {
  const db = await getDb();
  if (!db)
    return {
      totalRevenue: 0,
      totalOrders: 0,
      totalItems: 0,
      products: [] as StoreSalesRow[],
    };
  const conditions = [
    isNotNull(orders.storeItems),
    ne(orders.status, "cancelled"),
  ];
  if (from) conditions.push(gte(orders.createdAt, from));
  if (to) conditions.push(lte(orders.createdAt, to));
  const rows = await db
    .select({
      id: orders.id,
      storeItems: orders.storeItems,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(and(...conditions));

  const byProduct = new Map<string, StoreSalesRow>();
  let totalRevenue = 0;
  let totalItems = 0;
  for (const row of rows) {
    let items: {
      productId?: number;
      name: string;
      qty: number;
      price: number;
      salePrice?: number | null;
    }[] = [];
    try {
      items = JSON.parse(row.storeItems || "[]");
    } catch {
      continue;
    }
    for (const it of items) {
      const unit = it.salePrice ?? it.price ?? 0;
      const revenue = unit * (it.qty || 0);
      totalRevenue += revenue;
      totalItems += it.qty || 0;
      const key = it.productId != null ? `p${it.productId}` : it.name;
      const existing = byProduct.get(key);
      if (existing) {
        existing.qty += it.qty || 0;
        existing.revenue += revenue;
        existing.ordersCount += 1;
      } else {
        byProduct.set(key, {
          productId: it.productId ?? null,
          name: it.name,
          qty: it.qty || 0,
          revenue,
          ordersCount: 1,
        });
      }
    }
  }
  const products = Array.from(byProduct.values()).sort((a, b) => b.qty - a.qty);
  return {
    totalRevenue: Math.round(totalRevenue * 1000) / 1000,
    totalOrders: rows.length,
    totalItems,
    products,
  };
}

export type StoreSalesRow = {
  productId: number | null;
  name: string;
  qty: number;
  revenue: number;
  ordersCount: number;
};

export type StoreUnitConsumptionRow = {
  productId: number | null;
  name: string;
  unitLabel: string;
  unitFactor: number;
  soldQuantity: number;
  baseQuantityConsumed: number;
  revenue: number;
  ordersCount: number;
};

/** تقرير حركة وحدات المتجر: يوضح الوحدة المباعة وما استهلكته من الوحدة الأساسية. */
export async function getStoreUnitConsumptionReport(
  from: Date | null,
  to: Date | null,
  productId?: number | null,
) {
  const db = await getDb();
  if (!db) {
    return {
      totalOrders: 0,
      totalSoldQuantity: 0,
      totalBaseQuantityConsumed: 0,
      totalRevenue: 0,
      rows: [] as StoreUnitConsumptionRow[],
    };
  }
  const conditions = [isNotNull(orders.storeItems), ne(orders.status, "cancelled")];
  if (from) conditions.push(gte(orders.createdAt, from));
  if (to) conditions.push(lte(orders.createdAt, to));
  const orderRows = await db
    .select({ id: orders.id, storeItems: orders.storeItems })
    .from(orders)
    .where(and(...conditions));

  const grouped = new Map<string, StoreUnitConsumptionRow>();
  let totalSoldQuantity = 0;
  let totalBaseQuantityConsumed = 0;
  let totalRevenue = 0;
  for (const order of orderRows) {
    let items: Array<{
      productId?: number | null;
      name: string;
      qty: number;
      price?: number;
      salePrice?: number | null;
      lineTotal?: number | null;
      unitLabel?: string | null;
      unitFactor?: number | null;
    }>;
    try {
      items = JSON.parse(order.storeItems || "[]");
    } catch {
      continue;
    }
    for (const item of items) {
      if (productId != null && item.productId !== productId) continue;
      const soldQuantity = Number(item.qty) || 0;
      if (soldQuantity <= 0) continue;
      const unitFactor = Number(item.unitFactor) > 0 ? Number(item.unitFactor) : 1;
      const baseQuantityConsumed = soldQuantity * unitFactor;
      const revenue = Number(item.lineTotal ?? (item.salePrice ?? item.price ?? 0) * soldQuantity) || 0;
      const unitLabel = item.unitLabel?.trim() || "الوحدة الأساسية";
      const key = `${item.productId ?? item.name}::${unitLabel}::${unitFactor}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.soldQuantity += soldQuantity;
        existing.baseQuantityConsumed += baseQuantityConsumed;
        existing.revenue += revenue;
        existing.ordersCount += 1;
      } else {
        grouped.set(key, {
          productId: item.productId ?? null,
          name: item.name,
          unitLabel,
          unitFactor,
          soldQuantity,
          baseQuantityConsumed,
          revenue,
          ordersCount: 1,
        });
      }
      totalSoldQuantity += soldQuantity;
      totalBaseQuantityConsumed += baseQuantityConsumed;
      totalRevenue += revenue;
    }
  }
  const round3 = (value: number) => Math.round(value * 1000) / 1000;
  return {
    totalOrders: orderRows.length,
    totalSoldQuantity: round3(totalSoldQuantity),
    totalBaseQuantityConsumed: round3(totalBaseQuantityConsumed),
    totalRevenue: round3(totalRevenue),
    rows: Array.from(grouped.values())
      .map(row => ({ ...row, revenue: round3(row.revenue), baseQuantityConsumed: round3(row.baseQuantityConsumed) }))
      .sort((a, b) => b.baseQuantityConsumed - a.baseQuantityConsumed),
  };
}
// ==================== تصنيفات المتجر ====================

/** جميع التصنيفات (للوحة الإدارة) */
export async function getAllStoreCategories() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(storeCategories)
    .orderBy(storeCategories.sortOrder, desc(storeCategories.createdAt));
}

/** التصنيفات المفعلة فقط (لبوابة العملاء) */
export async function getActiveStoreCategories() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(storeCategories)
    .where(eq(storeCategories.isActive, true))
    .orderBy(storeCategories.sortOrder, desc(storeCategories.createdAt));
}

export async function createStoreCategory(data: InsertStoreCategory) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(storeCategories).values(data);
  return (result as unknown as [{ insertId: number }])[0].insertId;
}

export async function updateStoreCategory(
  id: number,
  data: Partial<InsertStoreCategory>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(storeCategories).set(data).where(eq(storeCategories.id, id));
}

/** حذف تصنيف مع فك ربط الأصناف المرتبطة به */
export async function deleteStoreCategory(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(storeProducts)
    .set({ categoryId: null })
    .where(eq(storeProducts.categoryId, id));
  await db.delete(storeCategories).where(eq(storeCategories.id, id));
}

// ==================== كوبونات الخصم ====================

/** جميع الكوبونات (للإدارة) */
export async function getAllCoupons() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(coupons).orderBy(desc(coupons.createdAt));
}

export async function getCouponById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getCouponByCode(code: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(coupons)
    .where(eq(coupons.code, code.trim().toUpperCase()))
    .limit(1);
  return rows[0] ?? null;
}

export async function createCoupon(data: typeof coupons.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(coupons).values(data);
  return (result as unknown as [{ insertId: number }])[0].insertId;
}

export async function updateCoupon(
  id: number,
  data: Partial<typeof coupons.$inferInsert>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(coupons).set(data).where(eq(coupons.id, id));
}

export async function deleteCoupon(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(coupons).where(eq(coupons.id, id));
}

/** تنفيذ إجراء موحّد على مجموعة كوبونات داخل معاملة واحدة. */
export async function bulkUpdateCoupons(
  ids: number[],
  action: "activate" | "deactivate" | "delete"
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const uniqueIds = Array.from(new Set(ids));
  if (uniqueIds.length === 0) return { affected: 0 };

  await db.transaction(async (tx) => {
    if (action === "delete") {
      await tx.delete(coupons).where(inArray(coupons.id, uniqueIds));
      return;
    }
    await tx
      .update(coupons)
      .set({ isActive: action === "activate" })
      .where(inArray(coupons.id, uniqueIds));
  });

  return { affected: uniqueIds.length };
}

/** عدد مرات استخدام العميل لكوبون معيّن */
export async function getCouponUsageCountByCustomer(
  couponId: number,
  customerId: number
) {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(couponUsageLog)
    .where(
      and(
        eq(couponUsageLog.couponId, couponId),
        eq(couponUsageLog.customerId, customerId)
      )
    );
  return Number(rows[0]?.n ?? 0);
}

/** تسجيل استخدام كوبون وزيادة العداد الإجمالي */
export async function logCouponUsage(data: typeof couponUsageLog.$inferInsert) {
  const db = await getDb();
  if (!db) return;
  await db.insert(couponUsageLog).values(data);
  await db
    .update(coupons)
    .set({ usedCount: sql`${coupons.usedCount} + 1` })
    .where(eq(coupons.id, data.couponId));
}

/** سجل استخدام الكوبونات (للإدارة) */
export async function getCouponUsageLog(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(couponUsageLog)
    .orderBy(desc(couponUsageLog.createdAt))
    .limit(limit);
}

/** حفظ رابط فاتورة PDF على الطلب */
export async function setOrderInvoicePdfUrl(orderId: number, url: string) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(orders)
    .set({ invoicePdfUrl: url })
    .where(eq(orders.id, orderId));
}

// ==================== DELIVERY ZONES (مناطق التوصيل المدفوعة) ====================
/** جميع مناطق التوصيل (للإدارة) */
export async function getDeliveryZones() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(deliveryZones)
    .orderBy(deliveryZones.sortOrder, deliveryZones.id);
}

/** المناطق المفعّلة فقط (للعميل) */
export async function getActiveDeliveryZones() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(deliveryZones)
    .where(eq(deliveryZones.isActive, true))
    .orderBy(deliveryZones.sortOrder, deliveryZones.id);
}

export async function getDeliveryZoneById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(deliveryZones)
    .where(eq(deliveryZones.id, id))
    .limit(1);
  return rows[0];
}

export async function createDeliveryZone(data: {
  name: string;
  nameEn?: string | null;
  fee: string;
  centerLat?: string | null;
  centerLng?: string | null;
  radiusKm?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.insert(deliveryZones).values(data);
  return result[0].insertId;
}

export async function updateDeliveryZone(
  id: number,
  data: Partial<{
    name: string;
    nameEn: string | null;
    fee: string;
    centerLat: string | null;
    centerLng: string | null;
    radiusKm: string | null;
    isActive: boolean;
    sortOrder: number;
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(deliveryZones).set(data).where(eq(deliveryZones.id, id));
}

export async function deleteDeliveryZone(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(deliveryZones).where(eq(deliveryZones.id, id));
}

// ==================== ORDER APPROVAL (الموافقة الإدارية على الطلبات) ====================
/** الطلبات المعلّقة بانتظار موافقة الإدارة */
export async function getPendingApprovalOrders() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerId: orders.customerId,
      products: orders.products,
      storeItems: orders.storeItems,
      notes: orders.notes,
      status: orders.status,
      fulfillmentType: orders.fulfillmentType,
      deliveryOption: orders.deliveryOption,
      deliveryZoneName: orders.deliveryZoneName,
      deliveryAddress: orders.deliveryAddress,
      paymentMethod: orders.paymentMethod,
      paymentReceiptUrl: orders.paymentReceiptUrl,
      subtotal: orders.subtotal,
      deliveryFee: orders.deliveryFee,
      couponCode: orders.couponCode,
      couponDiscount: orders.couponDiscount,
      grandTotal: orders.grandTotal,
      approvalStatus: orders.approvalStatus,
      createdAt: orders.createdAt,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(orders)
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .where(eq(orders.approvalStatus, "pending"))
    .orderBy(desc(orders.createdAt));
}

export async function countPendingApprovalOrders() {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ n: sql<number>`count(*)` })
    .from(orders)
    .where(eq(orders.approvalStatus, "pending"));
  return Number(rows[0]?.n ?? 0);
}

/** موافقة الإدارة على طلب معلّق (يصبح متاحاً للمناديب) */
export async function approveOrder(orderId: number, adminId?: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(orders)
    .set({
      approvalStatus: "approved",
      approvedAt: new Date(),
      approvedBy: adminId ?? null,
    })
    .where(eq(orders.id, orderId));
}

/** رفض الطلب المعلّق مع سبب (يُلغى الطلب) */
export async function rejectOrder(
  orderId: number,
  adminId?: number,
  reason?: string
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(orders)
    .set({
      approvalStatus: "rejected",
      approvedAt: new Date(),
      approvedBy: adminId ?? null,
      rejectionReason: reason ?? null,
      status: "cancelled",
    })
    .where(eq(orders.id, orderId));
}

/** حفظ رابط إيصال الدفع المرفوع من العميل */
export async function setOrderPaymentReceipt(orderId: number, url: string) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(orders)
    .set({ paymentReceiptUrl: url })
    .where(eq(orders.id, orderId));
}

// ==================== سجل تدقيق الموافقة/الرفض ====================
/**
 * سجل تدقيق الطلبات التي تمت الموافقة عليها أو رفضها، مع اسم المدير ووقت الإجراء.
 * `decision` يقتصر على approved / rejected لأنها الحالات التي تُسجّل فعلياً.
 */
export async function getApprovalAuditLog(opts?: {
  limit?: number;
  decision?: "approved" | "rejected";
}) {
  const db = await getDb();
  if (!db) return [];
  const limit = Math.min(Math.max(opts?.limit ?? 100, 1), 500);
  const conditions = opts?.decision
    ? and(
        eq(orders.approvalStatus, opts.decision),
        isNotNull(orders.approvedAt)
      )
    : and(
        inArray(orders.approvalStatus, ["approved", "rejected"]),
        isNotNull(orders.approvedAt)
      );
  return db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      customerId: orders.customerId,
      customerName: customers.name,
      customerPhone: customers.phone,
      grandTotal: orders.grandTotal,
      paymentMethod: orders.paymentMethod,
      fulfillmentType: orders.fulfillmentType,
      deliveryZoneName: orders.deliveryZoneName,
      paymentReceiptUrl: orders.paymentReceiptUrl,
      approvalStatus: orders.approvalStatus,
      approvedAt: orders.approvedAt,
      approvedBy: orders.approvedBy,
      adminName: admins.name,
      adminUsername: admins.username,
      rejectionReason: orders.rejectionReason,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .leftJoin(admins, eq(orders.approvedBy, admins.id))
    .where(conditions)
    .orderBy(desc(orders.approvedAt))
    .limit(limit);
}

/** إحصاء سريع لقرارات الموافقة (للعرض في رأس صفحة السجل) */
export async function getApprovalAuditStats() {
  const db = await getDb();
  if (!db) return { approved: 0, rejected: 0 };
  const rows = await db
    .select({ status: orders.approvalStatus, n: sql<number>`count(*)` })
    .from(orders)
    .where(inArray(orders.approvalStatus, ["approved", "rejected"]))
    .groupBy(orders.approvalStatus);
  let approved = 0;
  let rejected = 0;
  for (const r of rows) {
    if (r.status === "approved") approved = Number(r.n ?? 0);
    if (r.status === "rejected") rejected = Number(r.n ?? 0);
  }
  return { approved, rejected };
}

/** يعيد أحدث محاولات Tap الفاشلة ببيانات تشغيلية منقّحة للوحة الإدارة فقط. */
export async function listRecentTapPaymentFailures(limit = 10) {
  const db = await getDb();
  if (!db) return [];
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
  return db
    .select({
      id: paymentTransactions.id,
      orderId: paymentTransactions.orderId,
      orderNumber: paymentTransactions.orderNumber,
      environment: paymentTransactions.environment,
      status: paymentTransactions.status,
      expectedAmount: paymentTransactions.expectedAmount,
      currency: paymentTransactions.currency,
      failureCode: paymentTransactions.failureCode,
      failureMessage: paymentTransactions.failureMessage,
      createdAt: paymentTransactions.createdAt,
      webhookReceivedAt: paymentTransactions.webhookReceivedAt,
    })
    .from(paymentTransactions)
    .where(
      and(
        eq(paymentTransactions.provider, "tap"),
        inArray(paymentTransactions.status, ["failed", "cancelled", "expired"])
      )
    )
    .orderBy(desc(paymentTransactions.createdAt))
    .limit(safeLimit);
}

/** يعيد أحدث محاولات Tap مع فلاتر تشغيلية، دون أسرار أو بيانات بطاقة. */
export async function listRecentTapPaymentTransactions(
  options: {
    limit?: number;
    status?:
      | "all"
      | "pending"
      | "initiated"
      | "authorized"
      | "captured"
      | "failed"
      | "cancelled"
      | "expired";
    environment?: "all" | "test" | "live";
    search?: string;
  } = {}
) {
  const db = await getDb();
  if (!db) return [];
  const safeLimit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 25)));
  const conditions = [eq(paymentTransactions.provider, "tap")];
  if (options.status && options.status !== "all") {
    conditions.push(eq(paymentTransactions.status, options.status));
  }
  if (options.environment && options.environment !== "all") {
    conditions.push(eq(paymentTransactions.environment, options.environment));
  }
  const search = options.search?.trim();
  if (search) {
    const term = `%${search.slice(0, 100)}%`;
    conditions.push(
      or(
        like(paymentTransactions.orderNumber, term),
        like(paymentTransactions.providerChargeId, term),
        like(paymentTransactions.failureCode, term),
        like(paymentTransactions.failureMessage, term)
      )!
    );
  }
  return db
    .select({
      id: paymentTransactions.id,
      orderId: paymentTransactions.orderId,
      orderNumber: paymentTransactions.orderNumber,
      environment: paymentTransactions.environment,
      status: paymentTransactions.status,
      expectedAmount: paymentTransactions.expectedAmount,
      currency: paymentTransactions.currency,
      providerChargeId: paymentTransactions.providerChargeId,
      providerReference: paymentTransactions.providerReference,
      failureCode: paymentTransactions.failureCode,
      failureMessage: paymentTransactions.failureMessage,
      webhookVerified: paymentTransactions.webhookVerified,
      createdAt: paymentTransactions.createdAt,
      updatedAt: paymentTransactions.updatedAt,
      webhookReceivedAt: paymentTransactions.webhookReceivedAt,
    })
    .from(paymentTransactions)
    .where(and(...conditions))
    .orderBy(desc(paymentTransactions.createdAt))
    .limit(safeLimit);
}
