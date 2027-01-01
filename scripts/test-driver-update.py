"""اختبار تعديل بيانات المندوب من الإدارة: تسجيل دخول admin، تعديل الاسم والهاتف وكلمة المرور، التحقق من تسجيل دخول المندوب بالكلمة الجديدة ثم إرجاعها"""
import os
import json
import urllib.parse
import urllib.request

BASE = "http://localhost:3000/api/trpc"


def post(path, payload, headers=None):
    req = urllib.request.Request(
        f"{BASE}/{path}",
        data=json.dumps({"json": payload}).encode(),
        headers={"Content-Type": "application/json", **(headers or {})},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


def get(path, payload, headers=None):
    qs = urllib.parse.quote(json.dumps({"json": payload}))
    req = urllib.request.Request(f"{BASE}/{path}?input={qs}", headers=headers or {})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


# 1. تسجيل دخول الإدارة
login = post("auth.adminLogin", {"username": "admin", "password": os.environ["ADMIN_PASSWORD"]})
admin_token = login["result"]["data"]["json"]["token"]
H = {"Authorization": f"AdminToken {admin_token}"}
print("1. adminLogin OK")

# 2. جلب المندوب driver1
drivers = get("drivers.list", None, H)["result"]["data"]["json"]
d1 = next(d for d in drivers if d["username"] == "driver1")
orig = {"name": d1["name"], "phone": d1["phone"], "username": d1["username"]}
print("2. driver found:", orig["name"])

# 3. تعديل الاسم والهاتف وكلمة المرور
post("drivers.update", {"id": d1["id"], "name": "محمد علي المعدل", "phone": "07901234567", "username": "driver1", "password": "newpass456"}, H)
print("3. driver updated")

# 4. التحقق من التعديل
drivers2 = get("drivers.list", None, H)["result"]["data"]["json"]
d2 = next(d for d in drivers2 if d["id"] == d1["id"])
assert d2["name"] == "محمد علي المعدل" and d2["phone"] == "07901234567"
print("4. name/phone verified")

# 5. تسجيل دخول المندوب بكلمة المرور الجديدة
dl = post("auth.driverLogin", {"username": "driver1", "password": "newpass456"})
assert dl["result"]["data"]["json"]["token"]
print("5. driver login with new password OK")

# 6. تعديل بدون كلمة مرور (إبقاء الحالية) وإرجاع البيانات الأصلية
post("drivers.update", {"id": d1["id"], "name": orig["name"], "phone": orig["phone"], "username": orig["username"], "password": ""}, H)
dl2 = post("auth.driverLogin", {"username": "driver1", "password": "newpass456"})
assert dl2["result"]["data"]["json"]["token"], "password should be unchanged when empty"
print("6. empty password keeps current password OK")

# 7. إعادة كلمة المرور الأصلية
post("drivers.update", {"id": d1["id"], "name": orig["name"], "phone": orig["phone"], "username": orig["username"], "password": os.environ["DRIVER1_PASSWORD"]}, H)
dl3 = post("auth.driverLogin", {"username": "driver1", "password": os.environ["DRIVER1_PASSWORD"]})
assert dl3["result"]["data"]["json"]["token"]
print("7. original password restored OK")

print("ALL DRIVER UPDATE TESTS PASSED")
