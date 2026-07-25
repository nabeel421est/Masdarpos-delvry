import { useAdminAuth } from "@/hooks/useAdminAuth";
import AdminLayout from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { Pencil, Plus, Truck, UserCheck, UserX } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

export default function AdminDrivers() {
  const { isAuthenticated, loading } = useAdminAuth();
  const [, navigate] = useLocation();
  const { t, dir, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", username: "", password: "" });
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ name: "", phone: "", username: "", password: "" });

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate("/");
  }, [isAuthenticated, loading, navigate]);

  const utils = trpc.useUtils();
  const { data: drivers, isLoading } = trpc.drivers.list.useQuery(undefined, { refetchInterval: 15000 });
  const createMutation = trpc.drivers.create.useMutation({
    onSuccess: () => {
      toast.success(t("driverAdded"));
      utils.drivers.list.invalidate();
      setOpen(false);
      setForm({ name: "", phone: "", username: "", password: "" });
    },
    onError: (e) => toast.error(e.message),
  });
  const toggleMutation = trpc.drivers.toggleActive.useMutation({
    onSuccess: () => {
      toast.success(t("driverUpdated"));
      utils.drivers.list.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.drivers.update.useMutation({
    onSuccess: () => {
      toast.success(t("driverUpdated"));
      utils.drivers.list.invalidate();
      setEditOpen(false);
      setEditId(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const openEdit = (driver: { id: number; name: string; phone: string; username: string }) => {
    setEditId(driver.id);
    setEditForm({ name: driver.name, phone: driver.phone, username: driver.username, password: "" });
    setEditOpen(true);
  };

  const fieldLabels: Record<string, string> = {
    name: t("driverName"),
    phone: t("driverPhone"),
    username: t("driverUsername"),
    password: t("driverPassword"),
  };

  const editFieldLabels: Record<string, string> = {
    ...fieldLabels,
    password: t("newPasswordOptional"),
  };

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">{t("drivers")}</h2>
            <p className="text-muted-foreground text-sm mt-1">{language === "ar" ? "إضافة وإدارة مندوبي التوصيل" : "Add and manage delivery drivers"}</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 me-2" />
                {t("addDriver")}
              </Button>
            </DialogTrigger>
            <DialogContent dir={dir}>
              <DialogHeader>
                <DialogTitle>{t("addDriver")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                {[
                  { key: "name", placeholder: language === "ar" ? "أحمد محمد" : "John Smith" },
                  { key: "phone", placeholder: "07XXXXXXXXX" },
                  { key: "username", placeholder: "ahmed123" },
                  { key: "password", placeholder: "••••••", type: "password" },
                ].map(({ key, placeholder, type }) => (
                  <div key={key}>
                    <Label className="mb-1.5 block">{fieldLabels[key]}</Label>
                    <Input
                      type={type ?? "text"}
                      placeholder={placeholder}
                      value={form[key as keyof typeof form]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    />
                  </div>
                ))}
                <Button
                  className="w-full"
                  onClick={() => createMutation.mutate(form)}
                  disabled={createMutation.isPending || !form.name || !form.phone || !form.username || !form.password}
                >
                  {createMutation.isPending ? t("loading") : t("addDriver")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* نافذة تعديل بيانات المندوب */}
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent dir={dir}>
            <DialogHeader>
              <DialogTitle>{t("editDriver")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {[
                { key: "name", placeholder: language === "ar" ? "أحمد محمد" : "John Smith" },
                { key: "phone", placeholder: "07XXXXXXXXX" },
                { key: "username", placeholder: "ahmed123" },
                { key: "password", placeholder: "••••••", type: "password" },
              ].map(({ key, placeholder, type }) => (
                <div key={key}>
                  <Label className="mb-1.5 block">{editFieldLabels[key]}</Label>
                  <Input
                    type={type ?? "text"}
                    placeholder={placeholder}
                    value={editForm[key as keyof typeof editForm]}
                    onChange={(e) => setEditForm({ ...editForm, [key]: e.target.value })}
                  />
                </div>
              ))}
              <Button
                className="w-full"
                onClick={() => editId && updateMutation.mutate({ id: editId, ...editForm })}
                disabled={
                  updateMutation.isPending ||
                  !editForm.name ||
                  !editForm.phone ||
                  !editForm.username ||
                  (editForm.password.length > 0 && editForm.password.length < 6)
                }
              >
                {updateMutation.isPending ? t("loading") : t("saveChanges")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
          </div>
        ) : drivers?.length === 0 ? (
          <Card className="border-0 shadow-sm">
            <CardContent className="py-16 text-center">
              <Truck className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">{t("noData")}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {drivers?.map((driver) => (
              <Card key={driver.id} className="border-0 shadow-sm">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Truck className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-semibold">{driver.name}</p>
                        <p className="text-xs text-muted-foreground">@{driver.username}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${driver.isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        {driver.isActive ? t("active") : t("inactive")}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${driver.isOnline ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                        {driver.isOnline ? t("online") : t("offline")}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground mb-4">📞 {driver.phone}</p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openEdit(driver)}
                    >
                      <Pencil className="h-4 w-4 me-2 text-sky-600" />
                      {t("edit")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => toggleMutation.mutate({ id: driver.id, isActive: !driver.isActive })}
                      disabled={toggleMutation.isPending}
                    >
                      {driver.isActive ? (
                        <><UserX className="h-4 w-4 me-2 text-red-500" /> {t("disableDriver")}</>
                      ) : (
                        <><UserCheck className="h-4 w-4 me-2 text-green-500" /> {t("enableDriver")}</>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
