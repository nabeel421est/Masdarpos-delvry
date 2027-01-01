"""اختبار تدفق بوابة المندوب: تسجيل الدخول، الطلبات المتاحة، الطلب الحالي، تحديث الموقع"""
import os
import json
import urllib.parse
import urllib.request

BASE = "http://localhost:3000/api/trpc"


def post(path, payload):
    req = urllib.request.Request(
        f"{BASE}/{path}",
        data=json.dumps({"json": payload}).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


def get(path, payload):
    qs = urllib.parse.quote(json.dumps({"json": payload}))
    with urllib.request.urlopen(f"{BASE}/{path}?input={qs}", timeout=15) as r:
        return json.load(r)


# 1. تسجيل دخول المندوب
login = post("auth.driverLogin", {"username": "driver1", "password": os.environ["DRIVER1_PASSWORD"]})
token = login["result"]["data"]["json"]["token"]
driver = login["result"]["data"]["json"]["driver"]
print("1. driverLogin OK:", driver["name"])

# 2. الطلبات المتاحة
avail = get("orders.available", {"token": token})
orders = avail["result"]["data"]["json"]
print(f"2. available orders: {len(orders)}")

# 3. الطلب النشط الحالي
active = get("orders.myActiveOrder", {"token": token})
cur = active["result"]["data"]["json"]
print("3. myActiveOrder:", cur["orderNumber"] if cur else "None")

# 4. تحديث الموقع الجغرافي
loc = post("drivers.updateLocation", {"token": token, "lat": 33.3152, "lng": 44.3661})
print("4. updateLocation:", loc["result"]["data"]["json"])

# 5. التدفق الكامل: قبول طلب متاح ثم تحديث مراحله حتى التسليم
if cur:
    print("5. driver already has active order, finishing it first")
    post("orders.updateStatus", {"token": token, "orderId": cur["id"], "status": "in_delivery"})
    post("orders.updateStatus", {"token": token, "orderId": cur["id"], "status": "delivered"})
    print("   previous order delivered")
    orders = get("orders.available", {"token": token})["result"]["data"]["json"]

if orders:
    target = orders[0]
    acc = post("orders.driverAccept", {"token": token, "orderId": target["id"]})
    print("5. driverAccept:", acc["result"]["data"]["json"])

    # يجب أن يظهر الطلب الآن في "طلبي الحالي"
    cur2 = get("orders.myActiveOrder", {"token": token})["result"]["data"]["json"]
    assert cur2 and cur2["id"] == target["id"], "order not in myActiveOrder!"
    print("6. myActiveOrder now:", cur2["orderNumber"], "status:", cur2["status"])

    # يجب ألا يظهر الطلب في المتاحة بعد القبول
    avail2 = get("orders.available", {"token": token})["result"]["data"]["json"]
    assert all(o["id"] != target["id"] for o in avail2), "order still visible in available!"
    print("7. order hidden from available orders: OK")

    # بدء التوصيل ثم التسليم
    post("orders.updateStatus", {"token": token, "orderId": target["id"], "status": "in_delivery"})
    cur3 = get("orders.myActiveOrder", {"token": token})["result"]["data"]["json"]
    assert cur3["status"] == "in_delivery"
    print("8. status in_delivery: OK")

    post("orders.updateStatus", {"token": token, "orderId": target["id"], "status": "delivered"})
    cur4 = get("orders.myActiveOrder", {"token": token})["result"]["data"]["json"]
    assert cur4 is None, "order should no longer be active after delivery"
    print("9. status delivered, no active order: OK")
else:
    print("5-9. skipped (no available orders to accept)")

print("ALL DRIVER PORTAL TESTS PASSED")
