import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import SafeImage from "@/components/common/SafeImage";
import { isRTL } from "@/i18n";
import { useLocalize } from "@/lib/localize";
import { categoryPath } from "@/lib/seo";
import { useCategoryStore } from "@/stores/useCategoryStore";

/** The product categories in the phone menu. Hidden when there are none (or they failed to load). */
export default function MenuCategories({ onNavigate }) {
  const { t, i18n } = useTranslation();
  const tr = useLocalize();
  const categories = useCategoryStore((state) => state.categories);
  const loading = useCategoryStore((state) => state.loading);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  if (!loading && categories.length === 0) return null;

  const Chevron = isRTL(i18n.language) ? ChevronLeft : ChevronRight;

  return (
    <nav aria-labelledby="menu-categories" className="mb-6 border-b pb-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="menu-categories" className="font-bold text-primary">{t("header.menu_categories")}</h2>
        <Link to="/products" onClick={onNavigate} className="py-2 text-xs font-bold text-secondary">
          {t("header.all_products")}
        </Link>
      </div>
      <ul>
        {loading
          ? Array.from({ length: 4 }, (_, i) => (
              <li key={i} aria-hidden="true" className="my-2 h-11 animate-pulse rounded-lg bg-slate-100" />
            ))
          : categories.map((category) => (
              <li key={category.id}>
                <Link
                  to={categoryPath(category)}
                  onClick={onNavigate}
                  className="flex items-center gap-3 py-2 text-sm font-medium text-gray-700 hover:text-secondary"
                >
                  <SafeImage
                    src={category.image ? `${import.meta.env.VITE_IMAGES_URL}/${category.image}` : undefined}
                    alt=""
                    loading="lazy"
                    className="h-11 w-11 shrink-0 rounded-lg bg-slate-100 object-cover"
                  />
                  <span className="min-w-0 flex-1">{tr(category, "name")}</span>
                  <Chevron aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              </li>
            ))}
      </ul>
    </nav>
  );
}
