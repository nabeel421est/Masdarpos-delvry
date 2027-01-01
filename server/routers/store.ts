import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { adminSessionProcedure } from "../adminProcedures";
import * as db from "../db";
import * as wa from "../whatsappService";
import { storagePut } from "../storage";
import { fetchLogoBase64, generatePurchaseInvoicePdf, uploadPurchaseInvoicePdf } from "../invoicePdf";
import { invokeLLM } from "../_core/llm";

async function purchaseInvoiceStoreMeta() {
  let storeName = "المتجر";
  let storePhone: string | null = null;
  let storeAddress: string | null = null;
  let taxNumber: string | null = null;
  try {
    const raw = await db.getAppSetting("store_info");
    if (raw) {
      const value = JSON.parse(raw) as { name?: string; phone?: string; address?: string; taxNumber?: string; tax_number?: string };
      storeName = value.name || storeName;
      storePhone = value.phone || null;
      storeAddress = value.address || null;
      taxNumber = value.taxNumber || value.tax_number || null;
    }
  } catch { /* use safe defaults */ }
  const logo = await db.getAppSetting("app_logo_url").catch(() => null);
  return { storeName, storePhone, storeAddress, taxNumber, logoBase64: await fetchLogoBase64(logo).catch(() => null) };
}

/** شريحة تسعير حسب الكمية */
const tierSchema = z.object({
  minQty: z.number().int().min(1),
  maxQty: z.number().int().min(1).nullable(),
  price: z.number().min(0).max(9999999),
});

/** الرصيد قد يكون سالباً (بيع قبل التوريد) أو كسرياً (أصناف الوزن). */
const stockQuantitySchema = z.number().min(-9999999).max(9999999);

/** وحدة بديلة مع عدد الوحدات الأساسية التي تمثلها، مثل كرتون = 12 حبة. */
const unitConversionSchema = z.object({
  barcode: z.string().trim().max(64).optional().default(""),
  label: z.string().trim().min(1).max(40),
  labelEn: z.string().trim().max(40).optional().nullable(),
  factor: z.number().min(0.001).max(9999999),
  price: z.number().min(0).max(9999999).optional().nullable(),
  cost: z.number().min(0).max(9999999).optional().nullable(),
});

const productSupplierSchema = z.object({
  supplierName: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(40).optional().nullable(),
  supplierCode: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  isPrimary: z.boolean().default(false),
});

const compositeItemSchema = z.object({
  componentProductId: z.number().int().positive(),
  unitLabel: z.string().trim().max(40).optional().nullable(),
  quantity: z.number().positive().max(9999999),
  unitCost: z.number().min(0).max(9999999),
});

const expiryDateSchema = z.string().regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

const productInput = z.object({
  name: z.string().min(1).max(200),
  nameEn: z.string().trim().max(200).optional().nullable(),
  productCode: z.string().trim().max(100).optional().nullable(),
  productType: z.enum(["standard", "bundle", "manufactured", "digital", "service"]).default("standard"),
  taxCategory: z.enum(["vat", "excise", "exempt"]).default("vat"),
  taxType: z.enum(["inclusive", "exclusive", "exempt"]).default("inclusive"),
  rawMaterialWarehouse: z.string().trim().max(100).optional().nullable(),
  description: z.string().max(500).optional().nullable(),
  descriptionEn: z.string().max(500).optional().nullable(),
  price: z.number().min(0).max(9999999),
  salePrice: z.number().min(0).max(9999999).optional().nullable(),
  saleUnitLabel: z.string().trim().max(40).optional().nullable(),
  saleEndsAt: z.number().int().optional().nullable(),
  saleQuantity: z.number().int().min(0).max(9999999).optional().nullable(),
  saleOncePerDay: z.boolean().default(false),
  maxPerOrder: z.number().int().min(1).max(9999999).optional().nullable(),
  stockQuantity: stockQuantitySchema.optional().nullable(),
  allowDeferredSale: z.boolean().default(true),
  reorderPoint: z.number().int().min(0).max(9999999).optional().nullable(),
  stockAlertEnabled: z.boolean().default(false),
  outOfStockBehavior: z.enum(["badge", "hide"]).default("badge"),
  // غياب الحقل يُبقي التاريخ المحفوظ، وnull يمسحه.
  expiryDate: expiryDateSchema.nullable().optional(),
  costPrice: z.number().min(0).max(9999999).optional().nullable(),
  unitLabel: z.string().trim().max(40).optional().nullable(),
  purchaseUnitLabel: z.string().trim().max(40).optional().nullable(),
  reorderQuantity: z.number().int().min(1).max(9999999).optional().nullable(),
  unitConversions: z.array(unitConversionSchema).max(20).optional().nullable(),
  barcode: z.string().max(64).optional().nullable(),
  tierPrices: z.array(tierSchema).max(3).optional().nullable(),
  imageUrl: z.string().max(500).optional().nullable(),
  category: z.string().max(100).optional().nullable(),
  categoryId: z.number().int().optional().nullable(),
  sortOrder: z.number().int().default(0),
  // لا يُنشر الصنف الجديد للمتجر إلا بعد اعتماد الإدارة صراحةً.
  isActive: z.boolean().default(false),
  suppliers: z.array(productSupplierSchema).max(10).default([]),
  compositeItems: z.array(compositeItemSchema).max(50).default([]),
});

const bulkProductImportInput = z.object({
  rows: z.array(z.object({
    name: z.string().trim().min(1).max(200),
    nameEn: z.string().trim().max(200).nullable(),
    productCode: z.string().trim().max(100).nullable(),
    barcode: z.string().trim().max(64).nullable(),
    category: z.string().trim().max(100).nullable(),
    taxCategory: z.enum(["vat", "excise", "exempt"]),
    taxType: z.enum(["inclusive", "exclusive", "exempt"]),
    costPrice: z.string().regex(/^\d+(\.\d{1,3})?$/).nullable(),
    price: z.string().regex(/^\d+(\.\d{1,3})?$/),
    stockQuantity: stockQuantitySchema.nullable(),
    unitLabel: z.string().trim().max(40).nullable(),
    isActive: z.boolean().default(false),
    unitConversions: z.array(unitConversionSchema).max(20).optional().nullable(),
  })).min(1).max(6000),
});

function validateSaleUnit(input: Pick<z.infer<typeof productInput>, "salePrice" | "saleUnitLabel" | "unitLabel" | "unitConversions">) {
  if (input.salePrice == null) return;
  const saleUnit = input.saleUnitLabel?.trim();
  const units = [input.unitLabel?.trim(), ...(input.unitConversions ?? []).map((conversion) => conversion.label.trim())].filter(Boolean);
  if (!saleUnit || !units.includes(saleUnit)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "حدد وحدة الصنف قبل تحديد سعر العرض" });
  }
}

async function assertUniqueProductIdentity(
  input: Pick<z.infer<typeof productInput>, "productCode" | "barcode" | "unitConversions">,
  excludeProductId?: number
) {
  const conflict = await db.findStoreProductIdentityConflict({
    productCode: input.productCode,
    barcode: input.barcode,
    unitBarcodes: input.unitConversions?.map((conversion) => conversion.barcode).filter(Boolean),
    excludeProductId,
  });
  if (!conflict) return;
  const label = conflict.field === "productCode" ? "رقم المنتج" : conflict.field === "unitBarcode" ? "باركود الوحدة" : "رقم الباركود";
  throw new TRPCError({
    code: "CONFLICT",
    message: `${label} مستخدم بالفعل للصنف «${conflict.product.name}».`,
  });
}

/** يتحقق من صحة مواد الصنف التجميعي أو التصنيعي ومن عدم تكرارها أو الإشارة إلى الصنف ذاته. */
async function assertValidCompositeInput(
  input: Pick<z.infer<typeof productInput>, "productType" | "rawMaterialWarehouse" | "compositeItems">,
  productId?: number
) {
  if (input.productType !== "bundle" && input.productType !== "manufactured") return;
  const productLabel = input.productType === "manufactured" ? "الصنف التصنيعي" : "الصنف التجميعي";
  const materialLabel = input.productType === "manufactured" ? "مواد التصنيع" : "عناصر التجميعة";
  if (!input.rawMaterialWarehouse?.trim()) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `يرجى اختيار مخزن المواد الخام لـ${productLabel}` });
  }
  if (input.compositeItems.length === 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `أضف مادة واحدة على الأقل إلى ${materialLabel}` });
  }
  const componentIds = input.compositeItems.map((item) => item.componentProductId);
  if (new Set(componentIds).size !== componentIds.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `لا يمكن تكرار الصنف نفسه داخل ${materialLabel}` });
  }
  if (productId && componentIds.includes(productId)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `لا يمكن إضافة ${productLabel} نفسه ضمن مواده` });
  }
  const components = await db.getStoreProductsByIds(componentIds);
  if (components.length !== componentIds.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `أحد أصناف ${materialLabel} لم يعد متاحاً` });
  }
}

const categoryInput = z.object({
  name: z.string().min(1).max(100),
  imageUrl: z.string().max(500).optional().nullable(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

const inventoryMovementType = z.enum([
  "opening",
  "purchase",
  "sale",
  "adjustment_in",
  "adjustment_out",
  "stock_count",
  "return",
]);

const purchaseOrderInput = z.object({
  supplierName: z.string().max(200).optional().nullable(),
  supplierPhone: z.string().max(40).optional().nullable(),
  source: z.enum(["manual", "low_stock"]).default("manual"),
  notes: z.string().max(5000).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(9999999),
        purchaseUnitLabel: z.string().trim().max(40).optional().nullable(),
        unitCost: z.number().min(0).max(9999999).optional().nullable(),
      })
    )
    .min(1)
    .max(50),
});

/** التحقق من أن سعر العرض أقل من سعر البيع العادي للوحدة المستهدفة، وليس أقل من سعر الشراء. */
function validateSalePrice(
  price: number,
  salePrice: number | null | undefined,
  saleUnitLabel?: string | null,
  unitConversions?: z.infer<typeof productInput>["unitConversions"],
) {
  const selectedUnit = unitConversions?.find((conversion) => conversion.label.trim() === saleUnitLabel?.trim());
  const originalPrice = selectedUnit?.price ?? price;
  if (salePrice != null && salePrice >= originalPrice) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "سعر العرض يجب أن يكون أقل من السعر الأصلي",
    });
  }
}

/** التحقق من صحة شرائح التسعير: مرتبة، غير متداخلة، الأخيرة قد تكون مفتوحة (maxQty=null) */
export function validateTiers(
  tiers: { minQty: number; maxQty: number | null; price: number }[] | null | undefined
) {
  if (!tiers || tiers.length === 0) return;
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  for (let i = 0; i < sorted.length; i++) {
    const t = sorted[i];
    if (t.maxQty != null && t.maxQty < t.minQty) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "حد الكمية الأعلى يجب ألا يقل عن الحد الأدنى في الشريحة",
      });
    }
    if (i < sorted.length - 1) {
      const next = sorted[i + 1];
      if (t.maxQty == null || next.minQty <= t.maxQty) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "شرائح التسعير متداخلة — يجب أن تكون نطاقات الكمية متتالية وغير متقاطعة",
        });
      }
    }
  }
}

/** يتحقق من أن الوحدات البديلة فريدة وترتبط بوحدة أساسية معرفة. */
export function validateUnitConversions(
  conversions: { barcode?: string; label: string; factor: number }[] | null | undefined,
  baseUnitLabel: string | null | undefined,
) {
  if (!conversions || conversions.length === 0) return;
  const baseUnit = baseUnitLabel?.trim();
  if (!baseUnit) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "أدخل وحدة البيع الأساسية قبل إضافة معاملات التحويل" });
  }
  const normalizedLabels = conversions.map((conversion) => conversion.label.trim().toLocaleLowerCase());
  if (normalizedLabels.some((label) => label === baseUnit.toLocaleLowerCase())) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "لا تكرر وحدة البيع الأساسية ضمن الوحدات البديلة" });
  }
  if (new Set(normalizedLabels).size !== normalizedLabels.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن تكرار الوحدة البديلة نفسها" });
  }
  const normalizedBarcodes = conversions.map((conversion) => conversion.barcode?.trim().toLocaleLowerCase()).filter(Boolean);
  if (new Set(normalizedBarcodes).size !== normalizedBarcodes.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكن تكرار باركود الوحدة البديلة نفسه" });
  }
}

/** تحويل الشرائح إلى JSON مخزّن (مرتبة تصاعدياً) */
function tiersToJson(
  tiers: { minQty: number; maxQty: number | null; price: number }[] | null | undefined
): string | null {
  if (!tiers || tiers.length === 0) return null;
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  return JSON.stringify(sorted);
}

/** تحويل معاملات الوحدات إلى JSON ثابت للحفظ. */
function unitConversionsToJson(
  conversions: { barcode?: string; label: string; labelEn?: string | null; factor: number; price?: number | null; cost?: number | null }[] | null | undefined,
): string | null {
  if (!conversions || conversions.length === 0) return null;
  return JSON.stringify(conversions.map((conversion) => ({
    barcode: conversion.barcode?.trim() || "",
    label: conversion.label.trim(),
    labelEn: conversion.labelEn?.trim() || null,
    factor: conversion.factor,
    price: conversion.price == null ? null : conversion.price,
    cost: conversion.cost == null ? null : conversion.cost,
  })));
}

export const storeRouter = router({
  translateProductName: adminSessionProcedure
    .input(z.object({
      text: z.string().trim().min(1).max(200),
      sourceLanguage: z.enum(["ar", "en"]),
      targetLanguage: z.enum(["ar", "en"]),
    }).refine((value) => value.sourceLanguage !== value.targetLanguage, {
      message: "لا يمكن ترجمة الاسم إلى اللغة نفسها",
    }))
    .mutation(async ({ input }) => {
      const sourceLabel = input.sourceLanguage === "ar" ? "Arabic" : "English";
      const targetLabel = input.targetLanguage === "ar" ? "Arabic" : "English";
      const result = await invokeLLM({
        model: "gemini-3.8-flash",
        // Gemini يستهلك جزءاً من الميزانية في التفكير؛ 120 كانت تنتهي قبل إخراج JSON.
        maxTokens: 1024,
        messages: [
          {
            role: "system",
            content: `You translate product names from ${sourceLabel} to ${targetLabel}. Return only a natural, concise retail product name. Preserve quantities, sizes, brands, and model numbers. Do not add explanations.`,
          },
          { role: "user", content: input.text },
        ],
        outputSchema: {
          name: "translated_product_name",
          strict: true,
          schema: {
            type: "object",
            properties: { translation: { type: "string" } },
            required: ["translation"],
            additionalProperties: false,
          },
        },
      });
      const content = result.choices[0]?.message?.content;
      const raw = typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content.filter((part) => part.type === "text").map((part) => part.text).join("\n")
          : "";
      let translated = "";
      try {
        translated = z.object({ translation: z.string().trim().min(1).max(200) }).parse(JSON.parse(raw)).translation;
      } catch {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "تعذر ترجمة اسم الصنف حالياً" });
      }
      return { translation: translated };
    }),
  /** ترجمة الأسماء العربية التي لا تملك اسماً إنجليزياً على دفعات صغيرة. */
  translateMissingProductNames: adminSessionProcedure
    .input(z.object({ productIds: z.array(z.number().int().positive()).min(1).max(30) }))
    .mutation(async ({ input }) => {
      const products = await db.getStoreProductsByIds(input.productIds);
      const missing = products.filter((product) => !product.nameEn?.trim());
      const arabicProducts = missing.filter((product) => /[\u0600-\u06FF]/.test(product.name));
      const directUpdates = missing
        .filter((product) => !/[\u0600-\u06FF]/.test(product.name))
        .map((product) => ({ id: product.id, nameEn: product.name.trim() }));
      const translatedUpdates: Array<{ id: number; nameEn: string }> = [];

      for (const product of arabicProducts) {
        const result = await invokeLLM({
          model: "gemini-3.8-flash",
          maxTokens: 1024,
          messages: [
            { role: "system", content: "Translate this Arabic retail product name to natural concise English. Preserve brands, quantities, sizes, and model numbers. Return only the translated name." },
            { role: "user", content: product.name },
          ],
          outputSchema: {
            name: "translated_product_name",
            strict: true,
            schema: {
              type: "object",
              properties: { translation: { type: "string" } },
              required: ["translation"],
              additionalProperties: false,
            },
          },
        });
        const content = result.choices[0]?.message?.content;
        const raw = typeof content === "string" ? content : Array.isArray(content) ? content.filter((part) => part.type === "text").map((part) => part.text).join("\n") : "";
        let translation = "";
        try {
          translation = z.object({ translation: z.string().trim().min(1).max(200) }).parse(JSON.parse(raw)).translation;
        } catch {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `تعذر ترجمة الصنف: ${product.name}` });
        }
        translatedUpdates.push({ id: product.id, nameEn: translation });
      }

      const updates = [...directUpdates, ...translatedUpdates];
      const updated = await db.updateStoreProductEnglishNames(updates);
      return { requested: input.productIds.length, missing: missing.length, updated, skipped: products.length - missing.length };
    }),
  // ==================== للعملاء ====================
  /** قائمة الأصناف المفعلة — عامة لعرضها في بوابة العملاء */
  listActive: publicProcedure.query(async () => {
    return db.getActiveStoreProducts();
  }),

  /** قائمة التصنيفات المفعلة — عامة لعرضها في بوابة العملاء */
  listActiveCategories: publicProcedure.query(async () => {
    return db.getActiveStoreCategories();
  }),

  // ==================== للإدارة ====================
  /** جميع الأصناف بما فيها غير المفعلة */
  listAll: adminSessionProcedure.query(async () => {
    return db.getAllStoreProducts();
  }),

  /** قائمة موردي صنف محدد لإظهارها وتعديلها في معالج الإدارة. */
  listProductSuppliers: adminSessionProcedure
    .input(z.object({ productId: z.number().int().positive() }))
    .query(async ({ input }) => db.getStoreProductSuppliers(input.productId)),

  /** قائمة الموردين الفريدة المحفوظة مسبقاً لاستخدامها في بطاقات الأصناف. */
  listSavedSuppliers: adminSessionProcedure.query(async () => db.listSavedStoreSuppliers()),

  /** مواد الصنف التجميعي أو التصنيعي لإظهارها وتعديلها في معالج الإدارة. */
  listProductCompositeItems: adminSessionProcedure
    .input(z.object({ productId: z.number().int().positive() }))
    .query(async ({ input }) => db.getStoreProductCompositeItems(input.productId)),

  create: adminSessionProcedure.input(productInput).mutation(async ({ input }) => {
    validateSaleUnit(input);
    validateSalePrice(input.price, input.salePrice, input.saleUnitLabel, input.unitConversions);
    validateTiers(input.tierPrices);
    validateUnitConversions(input.unitConversions, input.unitLabel);
    await assertUniqueProductIdentity(input);
    await assertValidCompositeInput(input);
    const id = await db.createStoreProduct({
      name: input.name,
      nameEn: input.nameEn?.trim() || null,
      productCode: input.productCode?.trim() || null,
      productType: input.productType,
      taxCategory: input.taxCategory,
      taxType: input.taxType,
      rawMaterialWarehouse: input.productType === "bundle" || input.productType === "manufactured" ? input.rawMaterialWarehouse?.trim() || null : null,
      description: input.description ?? null,
      descriptionEn: input.descriptionEn ?? null,
      price: String(input.price),
      salePrice: input.salePrice != null ? String(input.salePrice) : null,
      saleUnitLabel: input.salePrice != null ? input.saleUnitLabel?.trim() || null : null,
      saleEndsAt: input.saleEndsAt != null ? new Date(input.saleEndsAt) : null,
      saleQuantity: input.saleQuantity ?? null,
      saleOncePerDay: input.saleOncePerDay,
      maxPerOrder: input.maxPerOrder ?? null,
      stockQuantity: input.stockQuantity ?? null,
      allowDeferredSale: input.allowDeferredSale,
      reorderPoint: input.reorderPoint ?? null,
      stockAlertEnabled: input.stockAlertEnabled,
      outOfStockBehavior: input.outOfStockBehavior,
      expiryDate: input.expiryDate,
      costPrice: input.costPrice != null ? String(input.costPrice) : null,
      unitLabel: input.unitLabel?.trim() || null,
      purchaseUnitLabel: input.purchaseUnitLabel?.trim() || null,
      reorderQuantity: input.reorderQuantity ?? null,
      unitConversions: unitConversionsToJson(input.unitConversions),
      barcode: input.barcode?.trim() || null,
      tierPrices: tiersToJson(input.tierPrices),
      imageUrl: input.imageUrl ?? null,
      category: input.category ?? null,
      categoryId: input.categoryId ?? null,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    });
    await db.replaceStoreProductSuppliers(id, input.suppliers);
    await db.replaceStoreProductCompositeItems(id, input.productType === "bundle" || input.productType === "manufactured" ? input.compositeItems : []);
    if (input.stockQuantity != null) {
      await db.addInventoryMovement({
        productId: id,
        movementType: "opening",
        quantity: input.stockQuantity,
        quantityBefore: 0,
        quantityAfter: input.stockQuantity,
        referenceType: "product_create",
        note: "رصيد افتتاحي عند إنشاء الصنف",
      });
    }
    return { id };
  }),

  update: adminSessionProcedure
    .input(productInput.extend({ id: z.number().int() }))
    .mutation(async ({ input }) => {
      const existing = await db.getStoreProductById(input.id);
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "الصنف غير موجود" });
      }
      validateSaleUnit(input);
      validateSalePrice(input.price, input.salePrice, input.saleUnitLabel, input.unitConversions);
      validateTiers(input.tierPrices);
      validateUnitConversions(input.unitConversions, input.unitLabel);
      await assertUniqueProductIdentity(input, input.id);
      await assertValidCompositeInput(input, input.id);
      // عند تغيير سعر العرض أو كمية العرض يُعاد تصفير عداد المباع (يُعد عرضاً جديداً)
      const saleChanged =
        (input.salePrice ?? null) !==
          (existing.salePrice != null ? Number(existing.salePrice) : null) ||
        (input.saleQuantity ?? null) !== (existing.saleQuantity ?? null);
      await db.updateStoreProduct(input.id, {
        name: input.name,
        nameEn: input.nameEn?.trim() || null,
        productCode: input.productCode?.trim() || null,
        productType: input.productType,
        taxCategory: input.taxCategory,
        taxType: input.taxType,
        rawMaterialWarehouse: input.productType === "bundle" || input.productType === "manufactured" ? input.rawMaterialWarehouse?.trim() || null : null,
        description: input.description ?? null,
        descriptionEn: input.descriptionEn ?? null,
        price: String(input.price),
        salePrice: input.salePrice != null ? String(input.salePrice) : null,
        saleUnitLabel: input.salePrice != null ? input.saleUnitLabel?.trim() || null : null,
        saleEndsAt: input.saleEndsAt != null ? new Date(input.saleEndsAt) : null,
        saleQuantity: input.saleQuantity ?? null,
        saleOncePerDay: input.saleOncePerDay,
        maxPerOrder: input.maxPerOrder ?? null,
        ...(saleChanged ? { saleSoldCount: 0 } : {}),
        stockQuantity: input.stockQuantity ?? null,
        allowDeferredSale: input.allowDeferredSale,
        reorderPoint: input.reorderPoint ?? null,
        stockAlertEnabled: input.stockAlertEnabled,
        outOfStockBehavior: input.outOfStockBehavior,
        expiryDate: input.expiryDate,
        costPrice: input.costPrice != null ? String(input.costPrice) : null,
        unitLabel: input.unitLabel?.trim() || null,
        purchaseUnitLabel: input.purchaseUnitLabel?.trim() || null,
        reorderQuantity: input.reorderQuantity ?? null,
        unitConversions: unitConversionsToJson(input.unitConversions),
        barcode: input.barcode?.trim() || null,
        tierPrices: tiersToJson(input.tierPrices),
        imageUrl: input.imageUrl ?? null,
        category: input.category ?? null,
        categoryId: input.categoryId ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      });
      await db.replaceStoreProductSuppliers(input.id, input.suppliers);
      await db.replaceStoreProductCompositeItems(input.id, input.productType === "bundle" || input.productType === "manufactured" ? input.compositeItems : []);
      if (input.stockQuantity != null && input.stockQuantity !== (existing.stockQuantity ?? null)) {
        const quantityBefore = existing.stockQuantity ?? 0;
        await db.addInventoryMovement({
          productId: input.id,
          movementType: existing.stockQuantity == null ? "opening" : "stock_count",
          quantity: input.stockQuantity - quantityBefore,
          quantityBefore,
          quantityAfter: input.stockQuantity,
          referenceType: "product_update",
          note: "تحديث الرصيد من نموذج الصنف",
        });
      }
      return { success: true };
    }),

  /** تقرير مبيعات المتجر — الأصناف الأكثر طلباً وحجم الإيرادات */
  salesReport: adminSessionProcedure
    .input(
      z.object({
        fromTs: z.number().int().optional().nullable(),
        toTs: z.number().int().optional().nullable(),
      })
    )
    .query(async ({ input }) => {
      return db.getStoreSalesReport(
        input.fromTs != null ? new Date(input.fromTs) : null,
        input.toTs != null ? new Date(input.toTs) : null
      );
    }),

  /** تقرير الوحدات المباعة والكمية الأساسية المستهلكة لكل صنف */
  unitConsumptionReport: adminSessionProcedure
    .input(
      z.object({
        fromTs: z.number().int().optional().nullable(),
        toTs: z.number().int().optional().nullable(),
        productId: z.number().int().optional().nullable(),
      })
    )
    .query(async ({ input }) => {
      return db.getStoreUnitConsumptionReport(
        input.fromTs != null ? new Date(input.fromTs) : null,
        input.toTs != null ? new Date(input.toTs) : null,
        input.productId ?? null,
      );
    }),

  /** تقرير استفادة العملاء من العروض اليومية — اسم العميل والصنف والكمية والوفر والتاريخ */
  saleUsageReport: adminSessionProcedure
    .input(
      z.object({
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(5).max(100).default(20),
        customerId: z.number().int().optional().nullable(),
        productId: z.number().int().optional().nullable(),
        fromTs: z.number().int().optional().nullable(),
        toTs: z.number().int().optional().nullable(),
      })
    )
    .query(async ({ input }) => {
      return db.getSaleUsageLog({
        page: input.page,
        pageSize: input.pageSize,
        customerId: input.customerId ?? undefined,
        productId: input.productId ?? undefined,
        from: input.fromTs != null ? new Date(input.fromTs) : undefined,
        to: input.toTs != null ? new Date(input.toTs) : undefined,
      });
    }),

  toggleActive: adminSessionProcedure
    .input(z.object({ id: z.number().int(), isActive: z.boolean() }))
    .mutation(async ({ input }) => {
      await db.updateStoreProduct(input.id, { isActive: input.isActive });
      return { success: true };
    }),

  delete: adminSessionProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ input }) => {
      await db.deleteStoreProduct(input.id);
      return { success: true };
    }),

  // ==================== إدارة المخزون ====================
  inventory: router({
    /** الرصيد الحالي للأصناف مع آخر حركة لكل صنف. */
    summary: adminSessionProcedure.query(async () => db.getInventorySummary()),

    /** سجل الحركات مع فلترة اختيارية بالصنف أو النوع أو الفترة. */
    movements: adminSessionProcedure
      .input(
        z.object({
          productId: z.number().int().positive().optional(),
          movementType: inventoryMovementType.optional(),
          fromTs: z.number().int().optional(),
          toTs: z.number().int().optional(),
          limit: z.number().int().min(1).max(500).default(150),
        })
      )
      .query(async ({ input }) =>
        db.getInventoryMovements({
          productId: input.productId,
          movementType: input.movementType,
          from: input.fromTs ? new Date(input.fromTs) : undefined,
          to: input.toTs ? new Date(input.toTs) : undefined,
          limit: input.limit,
        })
      ),

    /** سجل تدقيق مستقل لتغييرات الرصيد القادمة من الأنظمة الخارجية عبر API. */
    externalAudit: adminSessionProcedure
      .input(z.object({ search: z.string().max(120).optional(), fromTs: z.number().int().optional(), toTs: z.number().int().optional(), limit: z.number().int().min(1).max(1000).default(300) }).optional())
      .query(async ({ input }) => db.getExternalInventoryAudit({ search: input?.search, from: input?.fromTs ? new Date(input.fromTs) : undefined, to: input?.toTs ? new Date(input.toTs) : undefined, limit: input?.limit ?? 300 })),

    /** تقرير مبيعات POS التي نتج عنها رصيد سالب، مع الموظف والوقت. */
    negativeStockSales: adminSessionProcedure
      .input(
        z.object({
          fromTs: z.number().int().optional(),
          toTs: z.number().int().optional(),
          limit: z.number().int().min(1).max(1000).default(200),
        }).optional()
      )
      .query(async ({ input }) =>
        db.getNegativeStockSales({
          from: input?.fromTs ? new Date(input.fromTs) : undefined,
          to: input?.toTs ? new Date(input.toTs) : undefined,
          limit: input?.limit ?? 200,
        })
      ),

    /** تسوية يدوية بفرق موجب أو سالب. */
    adjust: adminSessionProcedure
      .input(
        z.object({
          productId: z.number().int().positive(),
          quantityChange: z.number().int().min(-9999999).max(9999999).refine((v) => v !== 0),
          note: z.string().max(500).optional().nullable(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          return await db.adjustStoreStock({ ...input, adminId: ctx.admin.id });
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "تعذر تنفيذ تسوية المخزون",
          });
        }
      }),

    /** اعتماد رصيد فعلي بعد الجرد وتوثيق الفرق. */
    count: adminSessionProcedure
      .input(
        z.object({
          productId: z.number().int().positive(),
          countedQuantity: z.number().int().min(0).max(9999999),
          note: z.string().max(500).optional().nullable(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          return await db.setInventoryCount({ ...input, adminId: ctx.admin.id });
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "تعذر حفظ نتيجة الجرد",
          });
        }
      }),

    /** تطبيق نتائج جرد Excel دفعة واحدة بعد التحقق من الصفوف في الواجهة. */
    importCounts: adminSessionProcedure
      .input(
        z.object({
          items: z
            .array(
              z.object({
                productId: z.number().int().positive(),
                countedQuantity: z.number().int().min(0).max(9999999),
                note: z.string().max(500).optional().nullable(),
              })
            )
            .min(1)
            .max(500),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          return await db.applyInventoryCounts({ ...input, adminId: ctx.admin.id });
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "تعذر تطبيق تحديثات Excel",
          });
        }
      }),
    /** استيراد كتالوج الأصناف متعدد الأعمدة من Excel، مع التحديث بالباركود عند وجوده. */
    importProducts: adminSessionProcedure
      .input(bulkProductImportInput)
      .mutation(async ({ input }) => {
        try {
          return await db.bulkImportStoreProducts(input.rows.map(({ unitConversions, ...row }) => ({
            ...row,
            // الملف الذي لا يحوي وحدات بديلة لا يمسح الوحدات المحفوظة للصنف.
            ...(unitConversions === undefined ? {} : { unitConversions: unitConversionsToJson(unitConversions) }),
          })));
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "تعذر استيراد كتالوج الأصناف",
          });
        }
      }),
  }),

  purchaseOrders: router({
    /** قائمة مستندات التوريد وبنود كل مستند. */
    list: adminSessionProcedure.query(async () => db.getPurchaseOrders()),

    lowStockSuggestions: adminSessionProcedure.query(async () => db.getLowStockPurchaseSuggestions()),

    autoCreateLowStock: adminSessionProcedure.mutation(async ({ ctx }) => {
      const result = await db.ensureLowStockPurchaseOrders(ctx.admin.id);
      for (const created of result.created) {
        const order = await db.getPurchaseOrderById(created.id);
        if (!order?.supplierPhone?.trim()) {
          await db.updatePurchaseOrderCommunication(created.id, "skipped");
          continue;
        }
        if (!wa.isWhatsAppConfigured()) {
          await db.updatePurchaseOrderCommunication(created.id, "skipped");
          continue;
        }
        const orderLines = order.items
          .map(item => `• ${item.productName} × ${item.quantity}${item.purchaseUnitLabel ? ` (${item.purchaseUnitLabel})` : ""}`)
          .join("\n");
        const message = `طلب إعادة توريد تلقائي | Automatic Reorder\nالمرجع: ${order.reference}\nالمورد: ${order.supplierName ?? "غير محدد"}\n\nالأصناف:\n${orderLines}\n\nتم إنشاء الطلب لأن الرصيد بلغ حد إعادة الطلب.\nThe order was created automatically because stock reached its reorder point.`;
        try {
          const sent = await wa.trySendWhatsAppMessage(order.supplierPhone.trim(), message, "purchase_order");
          await db.updatePurchaseOrderCommunication(created.id, sent ? "sent" : "failed");
        } catch {
          await db.updatePurchaseOrderCommunication(created.id, "failed");
        }
      }
      return result;
    }),

    report: adminSessionProcedure
      .input(z.object({ fromTs: z.number().int().optional().nullable(), toTs: z.number().int().optional().nullable() }).optional())
      .query(async ({ input }) => db.getPurchaseOrderReport(input?.fromTs ? new Date(input.fromTs) : null, input?.toTs ? new Date(input.toTs) : null)),

    create: adminSessionProcedure.input(purchaseOrderInput).mutation(async ({ input, ctx }) => {
      try {
        const created = await db.createPurchaseOrder({
          supplierName: input.supplierName,
          supplierPhone: input.supplierPhone,
          source: input.source,
          notes: input.notes,
          createdByAdminId: ctx.admin.id,
          items: input.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            purchaseUnitLabel: item.purchaseUnitLabel,
            unitCost: item.unitCost != null ? String(item.unitCost) : null,
          })),
        });
        let whatsappStatus: "sent" | "failed" | "skipped" = "skipped";
        if (input.supplierPhone?.trim() && wa.isWhatsAppConfigured()) {
          const orderLines = created.items.map((item) => `• ${item.productName} × ${item.quantity}${item.unitCost ? ` — ${item.unitCost} BHD` : ""}`).join("\n");
          const message = `طلب شراء جديد | New Purchase Request\nالمرجع: ${created.reference}\nالمورد: ${input.supplierName ?? "غير محدد"}\n\nالأصناف:\n${orderLines}\n\nيرجى تأكيد التوفر وموعد التسليم.\nPlease confirm availability and delivery date.`;
          whatsappStatus = await wa.trySendWhatsAppMessage(input.supplierPhone.trim(), message, "purchase_order") ? "sent" : "failed";
          await db.updatePurchaseOrderCommunication(created.id, whatsappStatus);
        } else {
          await db.updatePurchaseOrderCommunication(created.id, whatsappStatus);
        }
        return { ...created, whatsappStatus };
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error instanceof Error ? error.message : "تعذر إنشاء أمر التوريد",
        });
      }
    }),

    receive: adminSessionProcedure
      .input(z.object({ id: z.number().int().positive(), items: z.array(z.object({ itemId: z.number().int().positive(), quantity: z.number().int().positive() })).max(500).optional() }))
      .mutation(async ({ input, ctx }) => {
        try {
          return await db.receivePurchaseOrder(input.id, ctx.admin.id, input.items);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "تعذر استلام أمر التوريد",
          });
        }
      }),

    resendWhatsApp: adminSessionProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        try {
          const order = await db.getPurchaseOrderById(input.id);
          if (!order) throw new Error("أمر التوريد غير موجود");
          if (!order.supplierPhone?.trim()) throw new Error("لا يوجد رقم واتساب للمورد");
          if (!wa.isWhatsAppConfigured()) throw new Error("خدمة واتساب غير مهيأة حالياً");
          const orderLines = order.items.map(item => `• ${item.productName} × ${item.quantity}${item.unitCost ? ` — ${item.unitCost} BHD` : ""}`).join("\n");
          const message = `طلب شراء جديد | New Purchase Request\nالمرجع: ${order.reference}\nالمورد: ${order.supplierName ?? "غير محدد"}\n\nالأصناف:\n${orderLines}\n\nيرجى تأكيد التوفر وموعد التسليم.\nPlease confirm availability and delivery date.`;
          const sent = await wa.trySendWhatsAppMessage(order.supplierPhone.trim(), message, "purchase_order");
          await db.updatePurchaseOrderCommunication(order.id, sent ? "sent" : "failed");
          if (!sent) throw new Error("تعذر إعادة إرسال طلب الشراء عبر واتساب");
          return { success: true };
        } catch (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "تعذر إعادة إرسال الطلب" });
        }
      }),

    convertToInvoice: adminSessionProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        try {
          const converted = await db.convertPurchaseOrderToInvoice(input.id);
          const order = await db.getPurchaseOrderById(input.id);
          if (!order) throw new Error("أمر التوريد غير موجود");
          if (order.invoicePdfUrl) return { ...converted, invoicePdfUrl: order.invoicePdfUrl, invoiceWhatsappStatus: order.invoiceWhatsappStatus === "sent" ? "sent" as const : order.invoiceWhatsappStatus === "failed" ? "failed" as const : "skipped" as const };
          const meta = await purchaseInvoiceStoreMeta();
          const pdf = await generatePurchaseInvoicePdf({
            invoiceNumber: converted.invoiceNumber,
            reference: order.reference,
            createdAt: order.invoiceConvertedAt ?? new Date(),
            ...meta,
            supplierName: order.supplierName,
            supplierPhone: order.supplierPhone,
            items: order.items,
            status: order.status,
          });
          const uploaded = await uploadPurchaseInvoicePdf(converted.invoiceNumber, pdf);
          await db.setPurchaseOrderInvoicePdfUrl(input.id, uploaded.url);
          let invoiceWhatsappStatus: "sent" | "failed" | "skipped" = "skipped";
          if (!order.supplierPhone?.trim()) {
            await db.updatePurchaseInvoiceWhatsApp(input.id, "skipped", "لا يوجد رقم هاتف للمورد");
          } else {
            try {
              await wa.sendWhatsAppDocument(
                order.supplierPhone.trim(),
                pdf.toString("base64"),
                `${converted.invoiceNumber}.pdf`,
                `فاتورة مشتريات | Purchase Invoice\nرقم الفاتورة: ${converted.invoiceNumber}\nالمرجع: ${order.reference}\nالمتجر: ${meta.storeName}`,
                "purchase_invoice"
              );
              invoiceWhatsappStatus = "sent";
              await db.updatePurchaseInvoiceWhatsApp(input.id, "sent");
            } catch (sendError) {
              const message = sendError instanceof Error ? sendError.message : "تعذر إرسال فاتورة المشتريات عبر واتساب";
              invoiceWhatsappStatus = "failed";
              await db.updatePurchaseInvoiceWhatsApp(input.id, "failed", message);
            }
          }
          return { ...converted, invoicePdfUrl: uploaded.url, invoiceWhatsappStatus };
        } catch (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "تعذر تحويل الطلب إلى فاتورة مشتريات" });
        }
      }),

    confirm: adminSessionProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        try {
          return await db.confirmPurchaseOrder(input.id);
        } catch (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "تعذر تأكيد طلب الشراء" });
        }
      }),

    cancel: adminSessionProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        try {
          return await db.cancelPurchaseOrder(input.id);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "تعذر إلغاء أمر التوريد",
          });
        }
      }),
  }),

  /** رفع صورة صنف إلى S3 وإرجاع رابطها */
  uploadImage: adminSessionProcedure
    .input(
      z.object({
        base64: z.string().min(1).max(4_500_000),
        mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
      })
    )
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 3 * 1024 * 1024) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "حجم الصورة يتجاوز 3 ميغابايت",
        });
      }
      const ext =
        input.mimeType === "image/png" ? "png" : input.mimeType === "image/jpeg" ? "jpg" : "webp";
      const fileKey = `store/product-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { url } = await storagePut(fileKey, buffer, input.mimeType);
      return { url };
    }),

  /** ربط صورة بصنف موجود دون المساس ببقية بياناته (يُستخدم عند نقل الصور بالجملة) */
  setProductImage: adminSessionProcedure
    .input(z.object({ id: z.number().int().positive(), imageUrl: z.string().trim().min(1).max(500).nullable() }))
    .mutation(async ({ input }) => {
      const existing = await db.getStoreProductById(input.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "الصنف غير موجود" });
      await db.updateStoreProduct(input.id, { imageUrl: input.imageUrl });
      return { success: true };
    }),

  /** حدود الطلب وتواريخ الانتهاء بالجملة؛ الحقل الغائب لا يتغير */
  setStockDetails: adminSessionProcedure
    .input(z.object({
      rows: z.array(z.object({
        id: z.number().int().positive(),
        reorderPoint: z.number().int().min(0).max(9999999).nullable().optional(),
        expiryDate: expiryDateSchema.nullable().optional(),
      })).min(1).max(500),
    }))
    .mutation(async ({ input }) => ({ updated: await db.updateStoreProductStockDetails(input.rows) })),

  // ==================== إدارة التصنيفات ====================
  /** جميع التصنيفات بما فيها غير المفعلة */
  listAllCategories: adminSessionProcedure.query(async () => {
    return db.getAllStoreCategories();
  }),

  createCategory: adminSessionProcedure
    .input(categoryInput)
    .mutation(async ({ input }) => {
      const id = await db.createStoreCategory({
        name: input.name,
        imageUrl: input.imageUrl ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      });
      return { id };
    }),

  updateCategory: adminSessionProcedure
    .input(categoryInput.extend({ id: z.number().int() }))
    .mutation(async ({ input }) => {
      await db.updateStoreCategory(input.id, {
        name: input.name,
        imageUrl: input.imageUrl ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      });
      return { success: true };
    }),

  toggleCategoryActive: adminSessionProcedure
    .input(z.object({ id: z.number().int(), isActive: z.boolean() }))
    .mutation(async ({ input }) => {
      await db.updateStoreCategory(input.id, { isActive: input.isActive });
      return { success: true };
    }),

  deleteCategory: adminSessionProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ input }) => {
      await db.deleteStoreCategory(input.id);
      return { success: true };
    }),

  /** رفع صورة تصنيف إلى S3 وإرجاع رابطها */
  uploadCategoryImage: adminSessionProcedure
    .input(
      z.object({
        base64: z.string().min(1).max(4_500_000),
        mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
      })
    )
    .mutation(async ({ input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 3 * 1024 * 1024) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "حجم الصورة يتجاوز 3 ميغابايت",
        });
      }
      const ext =
        input.mimeType === "image/png" ? "png" : input.mimeType === "image/jpeg" ? "jpg" : "webp";
      const fileKey = `store/category-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { url } = await storagePut(fileKey, buffer, input.mimeType);
      return { url };
    }),
});
