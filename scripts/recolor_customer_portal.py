"""تحويل فئات Tailwind السماوية (sky) في بوابة العميل إلى الطيف البنفسجي/الفوشيا
الذي يمثّل هوية البوابة، مع تحويل الأزرار الأساسية إلى صنف الهوية `.portal-btn`.

ملاحظة: تدرّجات الصور النائبة (violet→sky) تُحوّل إلى violet→fuchsia للحفاظ على
الطابع البنفسجي الموحّد، وشرائح مراحل الطلب تصبح بنفسجية بدل السماوية.

الاستخدام: python3 scripts/recolor_customer_portal.py
"""
from pathlib import Path

TARGET = Path(__file__).resolve().parent.parent / "client/src/pages/CustomerPortal.tsx"

# الترتيب مهم: الأنماط المركّبة أولاً حتى لا تُفكّكها البدائل المفردة
REPLACEMENTS = [
    # أزرار أساسية -> صنف الهوية
    ("w-full bg-sky-500 hover:bg-sky-600 text-white", "w-full portal-btn"),
    # تدرّجات
    ("from-violet-50 via-white to-sky-50", "from-violet-50 via-white to-fuchsia-50"),
    ("from-violet-50 to-sky-50", "from-violet-50 to-fuchsia-50"),
    ("from-sky-50 to-blue-100/70", "from-violet-50 to-purple-100/70"),
    ("from-sky-500 to-blue-600 text-white shadow-sky-300/50",
     "from-violet-500 to-purple-600 text-white shadow-violet-300/50"),
    ("from-sky-50/60", "from-violet-50/60"),
    # هالات وحلقات
    ("bg-sky-400/20", "bg-fuchsia-400/20"),
    ("ring-sky-400", "ring-violet-400"),
    ("ring-sky-300", "ring-violet-300"),
    ("shadow-sky-200", "shadow-violet-200"),
    ("decoration-sky-300", "decoration-violet-300"),
    ("accent-sky-500", "accent-violet-500"),
    # خلفيات
    ("bg-sky-50/70", "bg-violet-50/70"),
    ("bg-sky-50/60", "bg-violet-50/60"),
    ("bg-sky-500", "bg-violet-500"),
    ("bg-sky-100", "bg-violet-100"),
    ("bg-sky-50", "bg-violet-50"),
    # حدود
    ("border-sky-100", "border-violet-100"),
    ("border-sky-50", "border-violet-50"),
    ("border-sky-300", "border-violet-300"),
    # نصوص
    ("hover:text-sky-900", "hover:text-violet-900"),
    ("hover:text-sky-600", "hover:text-violet-600"),
    ("text-sky-800", "text-violet-800"),
    ("text-sky-700", "text-violet-700"),
    ("text-sky-600", "text-violet-600"),
    ("text-sky-500", "text-violet-500"),
    ("text-sky-400", "text-violet-400"),
]


def main() -> None:
    source = TARGET.read_text(encoding="utf-8")
    total = 0
    for old, new in REPLACEMENTS:
        count = source.count(old)
        if count:
            source = source.replace(old, new)
            total += count
            print(f"{old} -> {new}: {count}")
    TARGET.write_text(source, encoding="utf-8")
    print(f"total replacements: {total}")
    print(f"remaining 'sky-' occurrences: {source.count('sky-')}")


if __name__ == "__main__":
    main()
