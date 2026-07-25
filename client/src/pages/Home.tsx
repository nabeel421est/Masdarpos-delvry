import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Package, Truck, Users } from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "wouter";

export default function Home() {
  const { user, loading, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (isAuthenticated) navigate("/dashboard");
  }, [isAuthenticated, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-primary mb-4 shadow-lg">
            <Truck className="h-10 w-10 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-foreground">نظام التوصيل</h1>
          <p className="text-muted-foreground mt-2">لوحة تحكم الإدارة</p>
        </div>

        <Card className="shadow-xl border-0">
          <CardHeader className="text-center pb-2">
            <CardTitle className="text-xl">تسجيل الدخول</CardTitle>
            <CardDescription>سجّل دخولك للوصول إلى لوحة الإدارة</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <Button
              className="w-full h-12 text-base font-semibold"
              onClick={() => startLogin()}
            >
              تسجيل الدخول
            </Button>
          </CardContent>
        </Card>

        <div className="grid grid-cols-3 gap-4 mt-8">
          {[
            { icon: Package, label: "إدارة الطلبات" },
            { icon: Truck, label: "تتبع المندوبين" },
            { icon: Users, label: "إدارة العملاء" },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="text-center p-4 bg-white rounded-xl shadow-sm">
              <Icon className="h-6 w-6 text-primary mx-auto mb-2" />
              <p className="text-xs text-muted-foreground font-medium">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
