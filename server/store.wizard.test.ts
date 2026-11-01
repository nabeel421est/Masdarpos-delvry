import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../client/src/pages/AdminStore.tsx", import.meta.url), "utf8");
const adminLayout = readFileSync(new URL("../client/src/components/AdminLayout.tsx", import.meta.url), "utf8");
const translations = readFileSync(new URL("../client/src/i18n/translations.ts", import.meta.url), "utf8");
const schema = readFileSync(new URL("../drizzle/schema.ts", import.meta.url), "utf8");
const storeRouter = readFileSync(new URL("./routers/store.ts", import.meta.url), "utf8");
const dbSource = readFileSync(new URL("./db.ts", import.meta.url), "utf8");
const barcodeLabelsPage = readFileSync(new URL("../client/src/pages/AdminBarcodeLabels.tsx", import.meta.url), "utf8");
const appSource = readFileSync(new URL("../client/src/App.tsx", import.meta.url), "utf8");
const barcodeScanner = readFileSync(new URL("../client/src/components/BarcodeCameraScanner.tsx", import.meta.url), "utf8");
const customerPortal = readFileSync(new URL("../client/src/pages/CustomerPortal.tsx", import.meta.url), "utf8");
const imageCompression = readFileSync(new URL("../client/src/lib/imageCompression.ts", import.meta.url), "utf8");
const adminOrders = readFileSync(new URL("../client/src/pages/AdminOrders.tsx", import.meta.url), "utf8");
const couponsManager = readFileSync(new URL("../client/src/components/CouponsManager.tsx", import.meta.url), "utf8");
const pdfPreviewDialog = readFileSync(new URL("../client/src/components/PdfPreviewDialog.tsx", import.meta.url), "utf8");

describe("معالج إضافة الصنف", () => {
  it("يضغط صور العملاء والإدارة محلياً قبل الرفع مع الحفاظ على بديل آمن عند عدم جدوى الضغط", () => {
    expect(imageCompression).toContain("MAX_IMAGE_DIMENSION = 1600");
    expect(imageCompression).toContain("IMAGE_COMPRESSION_QUALITY = 0.82");
    expect(imageCompression).toContain("canvas.toBlob");
    expect(imageCompression).toContain("blob.size >= file.size");
    expect(source).toContain("compressImageFile(file)");
    expect(customerPortal).toContain("compressImageFile(file)");
    expect(customerPortal).toContain("receiptProcessing");
    ["storeImageCompressing", "storeImageUploading", "storeImageCompressed"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يعرض المراحل الخمس المتفق عليها مع مؤشرات تقدم قابلة للوصول", () => {
    expect(source).toContain("storeWizardStepBasics");
    expect(source).toContain("storeWizardStepPricing");
    expect(source).toContain("storeWizardStepOffers");
    expect(source).toContain("storeWizardStepStock");
    expect(source).toContain("storeWizardStepAdditional");
    expect(source).toContain('aria-current={active ? "step" : undefined}');
    expect(source).toContain("wizardStep + 1}/5");
  });

  it("يبقي حقول العرض اليومية ظاهرة ومعطلة إلى أن يتوفر سعر عرض", () => {
    expect(source).toContain('const hasSalePrice = Boolean(form.saleUnitLabel.trim()) && form.salePrice.trim() !== "" && Number(form.salePrice) > 0;');
    expect(source).toContain('disabled={!hasSalePrice} value={form.saleQuantity}');
    expect(source).toContain('disabled={!hasSalePrice} checked={form.saleOncePerDay}');
    expect(source).toContain('disabled={!hasSalePrice} value={form.saleEndsAt}');
  });

  it("يحافظ على الحقول التجارية المطلوبة والتحقق قبل الانتقال أو الحفظ", () => {
    [
      "form.name",
      "form.price",
      "form.tiers",
      "form.salePrice",
      "form.saleQuantity",
      "form.stockQuantity",
      "form.maxPerOrder",
      "form.outOfStockBehavior",
      "form.barcode",
      "form.sortOrder",
      "form.isActive",
    ].forEach((field) => expect(source).toContain(field));
    expect(source).toContain("const validateWizardStep");
    expect(source).toContain("const goToNextWizardStep");
    expect(source).toContain("onClick={handleSubmit}");
  });

  it("يوفر ترجمات عربية وإنجليزية لتسميات المراحل والتنقل", () => {
    ["storeWizardTitle", "storeWizardNext", "storeWizardPrevious", "storeWizardFinish"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يحفظ بيانات التشغيل الاختيارية والموردين دون إظهارها للعميل", () => {
    ["form.costPrice", "form.unitLabel", "form.reorderPoint", "form.stockAlertEnabled", "form.suppliers"].forEach((field) => {
      expect(source).toContain(field);
    });
    expect(source).toContain("trpc.store.listProductSuppliers.useQuery");
    expect(source).toContain("storeCostPriceHint");
    expect(source).toContain("storeSuppliersTitle");
    expect(source).toContain("storeReorderPointInvalid");
    ["costPrice", "unitLabel", "reorderPoint", "stockAlertEnabled", "storeProductSuppliers"].forEach((field) => {
      expect(schema).toContain(field);
    });
    expect(storeRouter).toContain("listProductSuppliers");
    expect(storeRouter).toContain("suppliers:");
  });

  it("يدعم بيانات تعريف الصنف والأنواع الخمسة في المعالج والعقود", () => {
    ["form.nameEn", "form.productCode", "form.productType", "productType: value as ProductType"].forEach((field) => {
      expect(source).toContain(field);
    });
    ["standard", "bundle", "manufactured", "digital", "service"].forEach((type) => {
      expect(source).toContain(`value=\"${type}\"`);
    });
    ["nameEn", "productCode", "productType"].forEach((field) => {
      expect(schema).toContain(field);
      expect(storeRouter).toContain(field);
    });
    [
      "storeProductNameEn",
      "storeProductCode",
      "storeProductType",
      "storeProductTypeStandard",
      "storeProductTypeBundle",
      "storeProductTypeManufactured",
      "storeProductTypeDigital",
      "storeProductTypeService",
    ].forEach((key) => expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2));
  });

  it("يعرض إعداد التجميعة تلقائياً للصنف التجميعي ويحفظ مكوّناته", () => {
    [
      "usesRawMaterials",
      "form.rawMaterialWarehouse",
      "form.compositeItems",
      "trpc.store.listProductCompositeItems.useQuery",
      "addCompositeItem",
      "updateCompositeItem",
      "removeCompositeItem",
      "compositeItemsTotal",
      "storeCompositeTitle",
      "storeRawMaterialWarehouse",
      "storeCompositeProduct",
      "storeCompositeQuantity",
      "storeCompositeCost",
      "storeCompositeTotal",
    ].forEach((field) => expect(source).toContain(field));
    expect(schema).toContain("storeProductCompositeItems");
    ["rawMaterialWarehouse", "componentProductId", "quantity", "unitCost"].forEach((field) => {
      expect(schema).toContain(field);
      expect(storeRouter).toContain(field);
    });
    ["listProductCompositeItems", "assertValidCompositeInput", "compositeItems:"].forEach((field) => {
      expect(storeRouter).toContain(field);
    });
    ["storeCompositeTitle", "storeRawMaterialWarehouse", "storeCompositeAddItem", "storeCompositeTotal"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يدعم بحث مكونات التجميعة بالاسم أو رقم الصنف أو رقم المنتج وإدراج النتيجة", () => {
    [
      "compositeSearch",
      "compositeSearchResults",
      "addCompositeProductFromSearch",
      "product.nameEn",
      "product.productCode",
      "product.barcode",
      "String(product.id)",
      "storeCompositeSearchLabel",
      "storeCompositeSearchPh",
      "storeCompositeSearchResults",
      "storeCompositeSearchEmpty",
    ].forEach((field) => expect(source).toContain(field));
    ["storeCompositeSearchLabel", "storeCompositeSearchHint", "storeCompositeSearchPh", "storeCompositeSearchResults", "storeCompositeSearchEmpty"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يدعم مسح باركود مكوّنات التجميعة واقتراح إجمالي التكلفة لتكلفة الوحدة", () => {
    [
      'import BarcodeCameraScanner from "@/components/BarcodeCameraScanner"',
      "compositeScannerOpen",
      "handleCompositeBarcodeDetected",
      "product.barcode?.trim().toLocaleLowerCase() === normalizedBarcode",
      "addCompositeProductFromSearch(matchedProduct)",
      "inventoryScanBarcode",
      "compositeSuggestedCost",
      "compositeCostManuallyEdited",
      "storeCompositeCostSuggestion",
      "storeCompositeUseSuggestedCost",
    ].forEach((field) => expect(source).toContain(field));
    ["storeCompositeCostSuggestion", "storeCompositeUseSuggestedCost"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يطلب إذن كاميرا الهاتف بالنقر المباشر ويوضح الحظر ويتيح التقاط الصور في البوابتين", () => {
    [
      "navigator.mediaDevices.getUserMedia",
      "inventoryCameraPermissionTitle",
      "inventoryCameraEnable",
      "inventoryCameraDenied",
      "inventoryCameraDeniedHint",
      "inventoryCameraRetry",
      'type CameraState = "ready" | "starting" | "active" | "denied" | "unavailable"',
    ].forEach((field) => expect(barcodeScanner).toContain(field));
    expect(customerPortal).toContain('capture="environment"');
    expect(customerPortal).toContain("benefitReceiptCapture");
    expect(source.match(/capture="environment"/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    ["inventoryCameraPermissionTitle", "inventoryCameraDenied", "benefitReceiptCapture", "benefitReceiptCameraHint"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يحفظ إذن كاميرا قارئ الباركود ولا يعيد طلبه بعد الموافقة", () => {
    expect(barcodeScanner).toContain('const CAMERA_PERMISSION_KEY = "masdar-camera-permission-granted"');
    expect(barcodeScanner).toContain('const CAMERA_PERMISSION_VERSION = "2"');
    expect(barcodeScanner).toContain("window.localStorage.setItem(CAMERA_PERMISSION_KEY, CAMERA_PERMISSION_VERSION)");
    expect(barcodeScanner).toContain('permission.state === "granted"');
  });

  it("يوفر قارئ باركود داخل بحث متجر العملاء ويعرض نتيجة المسح ضمن البحث الحالي", () => {
    [
      'import BarcodeCameraScanner from "@/components/BarcodeCameraScanner"',
      "storeBarcodeScannerOpen",
      "handleStoreBarcodeDetected",
      "setSearch(normalizedBarcode)",
      "setCategory(\"all\")",
      "storeScanBarcode",
      "<ScanLine className=\"h-4 w-4\" />",
    ].forEach((field) => expect(customerPortal).toContain(field));
    expect((translations.match(/storeScanBarcode:/g) ?? [])).toHaveLength(2);
  });

  it("يعرض مواد التصنيع للصنف التصنيعي مع رصيد المادة الحي ويحفظها ضمن عقد المكوّنات", () => {
    [
      'form.productType === "manufactured"',
      "usesRawMaterials",
      "isManufacturedProduct",
      "storeManufacturedTitle",
      "storeManufacturedSearchLabel",
      "storeManufacturedRemaining",
      "getMaterialRemainingQuantity",
      "storeManufacturedCostSuggestion",
      'data-testid="manufactured-materials-form"',
    ].forEach((field) => expect(source).toContain(field));
    ["componentStockQuantity", "storeProductCompositeItems"].forEach((field) => expect(dbSource).toContain(field));
    ["input.productType !== \"manufactured\"", "input.productType === \"manufactured\"", "replaceStoreProductCompositeItems"].forEach((field) => expect(storeRouter).toContain(field));
    ["storeManufacturedTitle", "storeManufacturedRemaining", "storeManufacturedCostSuggestion"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يعرض رقم المنتج ونوع الصنف في بطاقة الصنف ويحمي عقود التفرد من التراجع", () => {
    ["productCode", "productType", "<Hash", 't("storeProductTypeBundle")', "storeProductCode"].forEach((field) => {
      expect(source).toContain(field);
    });
    expect(schema).toContain('productCode: varchar("productCode", { length: 100 }).unique()');
    expect(schema).toContain('barcode: varchar("barcode", { length: 64 }).unique()');
    expect(storeRouter).toContain("findStoreProductIdentityConflict");
    expect(storeRouter).toContain('conflict.field === "productCode" ? "رقم المنتج"');
    expect(storeRouter).toContain('conflict.field === "unitBarcode" ? "باركود الوحدة"');
    expect(storeRouter).toContain("مستخدم بالفعل للصنف");
  });

  it("يعرض جميع الأصناف في جدول تشغيلي مع البحث والفلاتر والترقيم وإجراءات الإدارة", () => {
    [
      "productSearch",
      "productCategoryFilter",
      "productTypeFilter",
      "productStatusFilter",
      "filteredProducts",
      "paginatedProducts",
      "buildPageList",
      'data-testid="store-products-table"',
      'toggleMutation.mutate({ id: p.id, isActive: value })',
      "openEdit(p as ProductRow)",
      "setDeleteTarget(p as ProductRow)",
    ].forEach((field) => expect(source).toContain(field));
    ["storeProductsSearch", "storeFilterAllCategories", "storeTableBarcode", "storeProductsPageSummary"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("ينقل اختصارات جميع الأصناف والصنف الجديد إلى قسم الأصناف بالقائمة الجانبية", () => {
    expect(adminLayout).toContain('{ labelKey: "storeAllProductsAction", href: "/store" }');
    expect(adminLayout).toContain('{ labelKey: "storeAddProduct", href: "/store?create=1", action: "create" }');
    expect(adminLayout).toContain('item.action === "create"');
    expect(source).toContain('new URLSearchParams(window.location.search).get("create") === "1"');
    expect(source).toContain("createShortcutHandled");
    expect(source).not.toContain('t("storeQuickActions")');
    ["storeAllProductsAction", "storeAddProduct"].forEach((key) => {
      expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2);
    });
  });

  it("يبقي قائمة الإدارة قابلة للسحب مع شريط تمرير مستقل", () => {
    expect(adminLayout).toContain('import { ScrollArea } from "@/components/ui/scroll-area";');
    expect(adminLayout).toContain('<ScrollArea className="flex-1 min-h-0" dir={dir} type="always">');
    expect(adminLayout).toContain("منطقة مستقلة قابلة للسحب");
  });

  it("يوفر صفحة مستقلة لإعداد ومعاينة وطباعة ملصقات الباركود", () => {
    expect(appSource).toContain('path="/barcode-labels"');
    expect(adminLayout).toContain('href: "/barcode-labels"');
    [
      'import JsBarcode from "jsbarcode"',
      "trpc.store.listAll.useQuery",
      "searchPlaceholder",
      "updateQuantity",
      "orientation",
      "width",
      "height",
      "defaultFields",
      "buildPrintMarkup",
      "window.print()",
      "copy.print",
    ].forEach((field) => expect(barcodeLabelsPage).toContain(field));
  });

  it("يعرض معاينات الفواتير داخل التطبيق دون نافذة منبثقة، مع طباعة وتنزيل ومشاركة واتساب آمنة", () => {
    [adminOrders, couponsManager].forEach((pageSource) => {
      expect(pageSource).toContain('import { PdfPreviewDialog } from "@/components/PdfPreviewDialog"');
      expect(pageSource).toContain("URL.revokeObjectURL");
      expect(pageSource).not.toContain("window.open(");
    });
    expect(adminOrders).not.toContain("openPreviewPopup");
    expect(pdfPreviewDialog).toContain("frameWindow.print()");
    expect(pdfPreviewDialog).toContain("download={fileName}");
    expect(pdfPreviewDialog).toContain('src={url}');
    expect(pdfPreviewDialog).toContain("navigator.share");
    expect(pdfPreviewDialog).toContain("buildWhatsAppUrl");
    expect(pdfPreviewDialog).toContain("buildWhatsAppShareUrl");
    expect(pdfPreviewDialog).toContain("isPreparing");
    expect(pdfPreviewDialog).toContain("onLoad={() => setFrameLoading(false)}");
    [
      "invoicePreviewInAppDesc",
      "invoicePreviewPrint",
      "invoicePreviewDownload",
      "invoicePreviewShareWhatsapp",
      "invoicePreviewSharing",
      "invoicePreviewLoadingDisplay",
      "invoicePreviewShareMessage",
      "invoicePreviewSampleShareMessage",
      "invoicePreviewClose",
      "invoicePreviewUnavailable",
    ].forEach((key) => expect((translations.match(new RegExp(`${key}:`, "g")) ?? [])).toHaveLength(2));
  });

  it("يحمي نافذة تفاصيل الطلب من قيم storeItems النصية أو غير الصالحة", () => {
    expect(adminOrders).toContain("const price = Number(item?.price);");
    expect(adminOrders).toContain("const qty = Number(item?.qty);");
    expect(adminOrders).toContain("Number.isFinite(price)");
    expect(adminOrders).toContain("Number.isFinite(qty)");
    expect(adminOrders).toContain(".filter((item): item is NonNullable<typeof item> => item !== null)");
  });
});
