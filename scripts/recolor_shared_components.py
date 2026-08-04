"""توحيد ألوان المكوّنات المشتركة بين البوابات (التذييل، بنر التثبيت، جرس الإشعارات)
مع هوية النظام: تحويل الطيف السماوي الثابت إلى ألوان الهوية المحايدة (indigo/violet)
حتى تتناسق داخل بوابة العميل (بنفسجي) وبوابة المندوب (برتقالي) دون تضارب.

الاستخدام: python3 scripts/recolor_shared_components.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "client/src/components"

# طيف موحّد محايد يتناسق مع تدرّجات الهوية في كل البوابات
GENERIC = [
    ("bg-sky-500 hover:bg-sky-600", "bg-indigo-500 hover:bg-indigo-600"),
    ("from-sky-400 via-cyan-400 to-sky-500", "from-violet-400 via-fuchsia-400 to-indigo-500"),
    ("from-sky-400 to-sky-6", "from-violet-400 to-indigo-6"),
    ("ring-sky-300/50", "ring-indigo-300/50"),
    ("border-sky-200/80", "border-indigo-200/80"),
    ("border-sky-200/60", "border-indigo-200/60"),
    ("bg-sky-50/60", "bg-indigo-50/60"),
    ("bg-sky-500", "bg-indigo-500"),
    ("bg-sky-100", "bg-indigo-100"),
    ("bg-sky-50", "bg-indigo-50"),
    ("border-sky-100", "border-indigo-100"),
    ("hover:text-sky-700", "hover:text-indigo-700"),
    ("text-sky-900", "text-indigo-900"),
    ("text-sky-800", "text-indigo-800"),
    ("text-sky-700", "text-indigo-700"),
    ("text-sky-600/70", "text-indigo-600/70"),
    ("text-sky-600", "text-indigo-600"),
    ("text-sky-500", "text-indigo-500"),
    ("to-sky-50", "to-indigo-50"),
]

FILES = [
    "SiteFooter.tsx",
    "AddToHomeScreenBanner.tsx",
    "NotificationBell.tsx",
    "BannerCarousel.tsx",
    "ChatDialog.tsx",
]


def main() -> None:
    grand_total = 0
    for name in FILES:
        path = ROOT / name
        source = path.read_text(encoding="utf-8")
        before = source.count("sky-")
        for old, new in GENERIC:
            source = source.replace(old, new)
        path.write_text(source, encoding="utf-8")
        after = source.count("sky-")
        grand_total += before - after
        print(f"{name}: {before} -> {after} remaining")
    print(f"total replacements: {grand_total}")


if __name__ == "__main__":
    main()
