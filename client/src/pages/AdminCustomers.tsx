import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { LocationPicker } from "@/components/LocationPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/contexts/LanguageContext";
import { COUNTRIES } from "@/lib/countries";
import { trpc } from "@/lib/trpc";
import {
  Check,
  ChevronsUpDown,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Phone,
  Search,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type CustomerRow = {
  id: number;
  name: string;
  phone: string;
  country: string | null;
  city: string | null;
  flat: string | null;
  building: string | null;
  road: string | null;
  block: string | null;
  area: string | null;
  locationLat: string | null;
  locationLng: string | null;
  createdAt: Date | null;
  ordersCount: number;
};

// تحويل قيمة الدولة المخزنة (كود أو اسم عربي/إنجليزي قديم) إلى كود
function toCountryCode(raw: string | null): string {
  if (!raw) return "";
  const matched = COUNTRIES.find((c) => c.code === raw || c.ar === raw || c.en === raw);
  return matched?.code ?? raw;
}

function countryDisplay(raw: string | null, language: string): string {
  if (!raw) return "-";
  const matched = COUNTRIES.find((c) => c.code === raw || c.ar === raw || c.en === raw);
  if (!matched) return raw;
  return language === "ar" ? matched.ar : matched.en;
}

export default function AdminCustomers() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();
  const [search, setSearch] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const { data: customers, isLoading } = trpc.customers.list.useQuery(undefined, {
    refetchInterval: 30000,
  });

  const filtered = useMemo(() => {
    if (!customers) return [];
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.city ?? "").toLowerCase().includes(q) ||
        (c.area ?? "").toLowerCase().includes(q)
    );
  }, [customers, search]);

  const addressSummary = (c: CustomerRow) =>
    [c.flat, c.building, c.road, c.block, c.area].filter(Boolean).join("، ") || "-";

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">{t("customers")}</h2>
            <p className="text-muted-foreground text-sm mt-1">
              {language === "ar"
                ? "عرض بيانات العملاء المسجلين وتعديلها"
                : "View and edit registered customers' data"}
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              className="ps-9"
              placeholder={language === "ar" ? "بحث بالاسم أو الهاتف أو المدينة..." : "Search by name, phone or city..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : !filtered || filtered.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="py-16 text-center">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{t("noData")}</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-0 shadow-sm">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">{language === "ar" ? "الاسم" : "Name"}</TableHead>
                    <TableHead className="text-start">{language === "ar" ? "الهاتف" : "Phone"}</TableHead>
                    <TableHead className="text-start">{t("country")}</TableHead>
                    <TableHead className="text-start">{t("city")}</TableHead>
                    <TableHead className="text-start">{language === "ar" ? "العنوان" : "Address"}</TableHead>
                    <TableHead className="text-start">{language === "ar" ? "الموقع" : "Location"}</TableHead>
                    <TableHead className="text-start">{language === "ar" ? "الطلبات" : "Orders"}</TableHead>
                    <TableHead className="text-start">{language === "ar" ? "تاريخ التسجيل" : "Registered"}</TableHead>
                    <TableHead className="text-start">{language === "ar" ? "إجراءات" : "Actions"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium whitespace-nowrap">{c.name}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span dir="ltr" className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                          {c.phone}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{countryDisplay(c.country, language)}</TableCell>
                      <TableCell className="whitespace-nowrap">{c.city ?? "-"}</TableCell>
                      <TableCell className="max-w-[220px] truncate" title={addressSummary(c)}>
                        {addressSummary(c)}
                      </TableCell>
                      <TableCell>
                        {c.locationLat && c.locationLng ? (
                          <a
                            href={`https://www.google.com/maps?q=${c.locationLat},${c.locationLng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sky-600 hover:underline text-xs whitespace-nowrap"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            {language === "ar" ? "عرض" : "View"}
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-xs">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="inline-flex items-center gap-1">
                          <Package className="h-3 w-3" />
                          {c.ordersCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {c.createdAt
                          ? new Date(c.createdAt).toLocaleDateString(language === "ar" ? "ar-EG" : "en-US")
                          : "-"}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(c);
                            setEditOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5 me-1" />
                          {language === "ar" ? "تعديل" : "Edit"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {/* نافذة تعديل بيانات العميل */}
        <Dialog
          open={editOpen}
          onOpenChange={(open) => {
            setEditOpen(open);
            if (!open) setEditing(null);
          }}
        >
          <DialogContent dir={dir} className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader className={dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-sky-600" />
                {language === "ar" ? "تعديل بيانات العميل" : "Edit Customer"}
              </DialogTitle>
              <DialogDescription>
                {language === "ar"
                  ? "عدّل بيانات العميل ثم اضغط حفظ التعديلات"
                  : "Edit the customer's details, then press Save Changes"}
              </DialogDescription>
            </DialogHeader>
            {editing && (
              <EditCustomerForm
                customer={editing}
                onDone={() => {
                  setEditOpen(false);
                  setEditing(null);
                }}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}

// ==================== نموذج تعديل بيانات العميل ====================
function EditCustomerForm({ customer, onDone }: { customer: CustomerRow; onDone: () => void }) {
  const { t, language } = useLanguage();
  const utils = trpc.useUtils();

  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone);
  const [country, setCountry] = useState(toCountryCode(customer.country));
  const [countryOpen, setCountryOpen] = useState(false);
  const [city, setCity] = useState(customer.city ?? "");
  const [flat, setFlat] = useState(customer.flat ?? "");
  const [building, setBuilding] = useState(customer.building ?? "");
  const [road, setRoad] = useState(customer.road ?? "");
  const [block, setBlock] = useState(customer.block ?? "");
  const [area, setArea] = useState(customer.area ?? "");
  const [password, setPassword] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(
    customer.locationLat && customer.locationLng
      ? { lat: Number(customer.locationLat), lng: Number(customer.locationLng) }
      : null
  );

  const updateMutation = trpc.customers.update.useMutation({
    onSuccess: () => {
      toast.success(language === "ar" ? "تم حفظ بيانات العميل" : "Customer data saved");
      utils.customers.list.invalidate();
      onDone();
    },
    onError: (err) => toast.error(err.message || t("error")),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error(language === "ar" ? "الاسم قصير جداً" : "Name is too short");
      return;
    }
    if (phone.trim().length < 8) {
      toast.error(language === "ar" ? "رقم الهاتف غير صالح" : "Invalid phone number");
      return;
    }
    if (!country) {
      toast.error(t("countryRequired"));
      return;
    }
    if (!city.trim()) {
      toast.error(t("cityRequired"));
      return;
    }
    if (!flat.trim() || !building.trim() || !road.trim() || !block.trim() || !area.trim()) {
      toast.error(t("addressFieldsRequired"));
      return;
    }
    if (!location) {
      toast.error(t("locationRequired"));
      return;
    }
    if (password.length > 0 && password.length < 6) {
      toast.error(language === "ar" ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل" : "Password must be at least 6 characters");
      return;
    }
    updateMutation.mutate({
      id: customer.id,
      name: name.trim(),
      phone: phone.trim(),
      country,
      city: city.trim(),
      flat: flat.trim(),
      building: building.trim(),
      road: road.trim(),
      block: block.trim(),
      area: area.trim(),
      locationLat: location.lat,
      locationLng: location.lng,
      password: password || undefined,
    });
  };

  const selectedCountry = COUNTRIES.find((c) => c.code === country);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* الاسم والهاتف */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-2">
          <Label>{language === "ar" ? "الاسم" : "Name"} *</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>{language === "ar" ? "رقم الهاتف" : "Phone"} *</Label>
          <Input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      </div>
      {/* اختيار الدولة (قائمة قابلة للبحث) */}
      <div className="space-y-2">
        <Label>{t("country")} *</Label>
        <Popover open={countryOpen} onOpenChange={setCountryOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={countryOpen}
              className="w-full justify-between bg-white font-normal"
            >
              {selectedCountry
                ? language === "ar"
                  ? selectedCountry.ar
                  : selectedCountry.en
                : t("selectCountry")}
              <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command
              filter={(value, search) => {
                const c = COUNTRIES.find((x) => x.code === value);
                if (!c) return 0;
                const q = search.toLowerCase();
                return c.ar.includes(search) || c.en.toLowerCase().includes(q) ? 1 : 0;
              }}
            >
              <CommandInput placeholder={t("searchCountry")} />
              <CommandList>
                <CommandEmpty>{t("noCountryFound")}</CommandEmpty>
                <CommandGroup>
                  {COUNTRIES.map((c) => (
                    <CommandItem
                      key={c.code}
                      value={c.code}
                      onSelect={(val) => {
                        setCountry(val);
                        setCountryOpen(false);
                      }}
                    >
                      <Check className={`me-2 h-4 w-4 ${country === c.code ? "opacity-100" : "opacity-0"}`} />
                      {language === "ar" ? c.ar : c.en}
                      <span className="ms-auto text-xs text-muted-foreground">
                        {language === "ar" ? c.en : c.ar}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      {/* المدينة */}
      <div className="space-y-2">
        <Label>{t("city")} *</Label>
        <Input placeholder={t("enterCity")} value={city} onChange={(e) => setCity(e.target.value)} />
      </div>
      {/* العنوان التفصيلي */}
      <div className="space-y-2">
        <Label>{t("detailedAddress")} *</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder={t("flat")} value={flat} onChange={(e) => setFlat(e.target.value)} />
          <Input placeholder={t("building")} value={building} onChange={(e) => setBuilding(e.target.value)} />
          <Input placeholder={t("road")} value={road} onChange={(e) => setRoad(e.target.value)} />
          <Input placeholder={t("block")} value={block} onChange={(e) => setBlock(e.target.value)} />
          <Input className="col-span-2" placeholder={t("area")} value={area} onChange={(e) => setArea(e.target.value)} />
        </div>
      </div>
      {/* تحديد الموقع الدقيق على الخريطة */}
      <div className="space-y-2">
        <Label>{t("pickLocation")} *</Label>
        <LocationPicker value={location} onChange={setLocation} hint={t("tapMapToPick")} />
      </div>
      {/* كلمة مرور جديدة (اختياري) */}
      <div className="space-y-2">
        <Label>{language === "ar" ? "كلمة مرور جديدة (اختياري)" : "New password (optional)"}</Label>
        <Input
          type="password"
          placeholder={language === "ar" ? "اتركها فارغة للإبقاء على الحالية" : "Leave empty to keep current"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={updateMutation.isPending}>
        {updateMutation.isPending ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin me-2" />
            {t("loading")}
          </>
        ) : (
          <>
            <Check className="w-4 h-4 me-1" />
            {t("saveChanges")}
          </>
        )}
      </Button>
    </form>
  );
}
