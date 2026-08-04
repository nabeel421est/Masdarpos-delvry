"""تحويل فئات Tailwind السماوية (sky) في بوابة المندوب إلى الطيف البرتقالي/العنبري
الذي يمثّل هوية البوابة، مع تحويل الأزرار الأساسية إلى صنف الهوية `.portal-btn`.

الاستخدام: python3 scripts/recolor_driver_portal.py
"""
from pathlib import Path

TARGET = Path(__file__).resolve().parent.parent / "client/src/pages/DriverPortal.tsx"

# الترتيب مهم: الأنماط المركّبة أولاً حتى لا تُفكّكها البدائل المفردة
REPLACEMENTS = [
    ("bg-sky-500 hover:bg-sky-600 text-white", "portal-btn"),
    ("border-sky-200 text-sky-700", "border-orange-200 text-orange-700"),
    ("bg-sky-50 border border-sky-200", "bg-orange-50 border border-orange-200"),
    ("bg-sky-100 text-sky-700", "bg-orange-100 text-orange-700"),
    ("bg-sky-500", "bg-orange-500"),
    ("bg-sky-100", "bg-orange-100"),
    ("bg-sky-50", "bg-orange-50"),
    ("border-sky-200", "border-orange-200"),
    ("text-sky-800", "text-orange-800"),
    ("text-sky-700", "text-orange-700"),
    ("text-sky-600", "text-orange-600"),
    ("text-sky-500", "text-orange-500"),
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
    remaining = source.count("sky-")
    print(f"remaining 'sky-' occurrences: {remaining}")


if __name__ == "__main__":
    main()
