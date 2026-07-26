// حساب المسافة بين نقطتين جغرافيتين بصيغة Haversine (بالكيلومتر)
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // نصف قطر الأرض بالكيلومتر
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// تنسيق المسافة للعرض (م / كم)
export function formatDistance(km: number, lang: "ar" | "en" = "ar"): string {
  if (km < 1) {
    const meters = Math.round(km * 1000);
    return lang === "ar" ? `${meters} م` : `${meters} m`;
  }
  return lang === "ar" ? `${km.toFixed(1)} كم` : `${km.toFixed(1)} km`;
}
