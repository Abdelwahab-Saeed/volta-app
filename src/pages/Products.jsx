import ProductCard from '@/components/ProductCard';
import { ChevronDown, LayoutGrid, Search, Square, StretchHorizontal, Loader2 } from 'lucide-react';
import { SortDropdown } from '@/components/ui/SortDropdown';
import { useState, useEffect } from 'react';
import { Check } from 'lucide-react';
import PriceFilter from '@/components/products/PriceFilter';
import WideProductCard from '@/components/WideProductCard';
import { useCategoryStore } from '@/stores/useCategoryStore';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import useDebounce from '@/hooks/useDebounce';
import { useProductStore } from '@/stores/useProductStore';
import useSeo from '@/hooks/useSeo';
import { useTranslation } from 'react-i18next';
import { useLocalize } from '@/lib/localize';
import RichText from '@/components/common/RichText';
import {
  breadcrumbJsonLd,
  categoryPath,
  collectionJsonLd,
  idFromParam,
  jsonLdGraph,
  recordSeo,
} from '@/lib/seo';

/**
 * All products (/products) and one category (/category/12-automatic-stabilizers). Categories are real
 * pages with their own URL, title, description and structured data; the sidebar links to them.
 */
export default function Products() {
  const { t, i18n } = useTranslation();
  const lng = i18n.language === 'en' ? 'en' : 'ar';
  const tr = useLocalize();
  const [searchParams] = useSearchParams();
  const { categoryId: categoryParam } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // 'default' is the order set in the dashboard; the price sorts are the customer's choice.
  const [sort, setSort] = useState('default');

  // The applied price range [min, max] in pounds, or null for any price. PriceFilter keeps the thumbs
  // while dragging and only reports here when the range is settled, so dragging does not refetch.
  const [priceFilter, setPriceFilter] = useState(null);
  const [mode, setMode] = useState('grid');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 500);

  // Store
  const { products, pagination, priceRange, loading, error, fetchProducts } = useProductStore();
  const categories = useCategoryStore((state) => state.categories);
  const categoriesLoading = useCategoryStore((state) => state.loading);
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);

  // Local state for page to control fetch
  const [currentPage, setCurrentPage] = useState(1);

  // /category/12-slug, or the old /products?category=12 (redirected below).
  const legacyCategoryId = idFromParam(searchParams.get('category'));
  const categoryIdFromUrl = categoryParam !== undefined ? idFromParam(categoryParam) : null;
  const isCategoryPage = categoryParam !== undefined;
  const selectedCategory = categories.find(c => String(c.id) === categoryIdFromUrl) || null;
  const categoryMissing = isCategoryPage && !categoriesLoading && !selectedCategory;

  // A category with an outdated or missing slug in its URL moves to the canonical one.
  const canonicalPath = isCategoryPage ? (selectedCategory ? categoryPath(selectedCategory) : null) : '/products';
  useEffect(() => {
    if (isCategoryPage && canonicalPath && pathname !== canonicalPath) {
      navigate(canonicalPath, { replace: true, state: { canonicalRedirect: true } });
    }
  }, [isCategoryPage, canonicalPath, pathname, navigate]);

  // Another category has other prices: its price filter starts over. Then any change of filter or order
  // goes back to the first page (page 5 of the old results may not exist). Both are adjusted while
  // rendering, not in an effect, so the stale combination is never fetched.
  const [filterCategory, setFilterCategory] = useState(categoryIdFromUrl);
  if (filterCategory !== categoryIdFromUrl) {
    setFilterCategory(categoryIdFromUrl);
    setPriceFilter(null);
  }
  const filtersKey = JSON.stringify([categoryIdFromUrl, sort, priceFilter, debouncedSearch]);
  const [pageFilters, setPageFilters] = useState(filtersKey);
  if (pageFilters !== filtersKey) {
    setPageFilters(filtersKey);
    setCurrentPage(1);
  }

  const categoryName = tr(selectedCategory, 'name');
  const categoryDescription = tr(selectedCategory, 'description');
  const categorySeo = selectedCategory ? recordSeo(selectedCategory, lng) : null;
  const heading = categoryName || t('products_page.all_products');
  useSeo({
    // Wait for the category list, so a category page never shows the "all products" tags for a moment.
    ready: !isCategoryPage || !categoriesLoading,
    title: categorySeo?.title || (categoryMissing ? t('products_page.no_products') : t('products_page.all_products')),
    description: categorySeo
      ? (categorySeo.description || t('seo.category_description', { name: categoryName }))
      : t('seo.products_description'),
    canonical: canonicalPath ?? undefined,
    noindex: categoryMissing,
    jsonLd: categoryMissing ? null : jsonLdGraph([
      collectionJsonLd({
        name: heading,
        description: categorySeo?.description,
        path: canonicalPath ?? '/products',
        products: loading ? [] : products,
      }),
      breadcrumbJsonLd([
        { name: t('header.home'), path: '/' },
        { name: t('header.products'), path: '/products' },
        ...(selectedCategory ? [{ name: categoryName, path: canonicalPath }] : []),
      ]),
    ]),
  });

  // Served from the shared store: Header has almost always fetched these
  // already by the time this page mounts, so this resolves without a request.
  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // Fetch products when filters change (including category from URL)
  const redirectingFromLegacyUrl = Boolean(legacyCategoryId) && !isCategoryPage;
  useEffect(() => {
    if (redirectingFromLegacyUrl) return;
    const params = { page: currentPage, limit: 12 };

    // No sort: the API's own order, the one set in the dashboard.
    if (sort === 'price_asc') params.sort = 'asc';
    if (sort === 'price_desc') params.sort = 'desc';

    if (priceFilter) {
      params.min_price = priceFilter[0];
      params.max_price = priceFilter[1];
    }

    if (debouncedSearch) {
      params.search = debouncedSearch;
    }

    if (categoryIdFromUrl) {
      params.category = categoryIdFromUrl;
    }

    fetchProducts(params);
  }, [redirectingFromLegacyUrl, currentPage, categoryIdFromUrl, sort, priceFilter, debouncedSearch, fetchProducts]);

  const handlePageChange = (page) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // The old category URLs (/products?category=12) are still linked from outside; they move to the
  // category page, which then settles on its canonical URL.
  if (redirectingFromLegacyUrl) {
    return <Navigate to={`/category/${legacyCategoryId}`} replace state={{ canonicalRedirect: true }} />;
  }

  return (
    <>
      <div className="bg-light-background px-4 md:px-10 lg:px-40 py-8">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold text-primary mb-4">
            {heading}
          </h1>
          <nav aria-label={t('product.breadcrumb')} className="flex gap-2 items-center text-primary text-sm md:text-base">
            <Link to="/" className="hover:underline">{t('header.home')}</Link>
            <Square fill='true' size={8} aria-hidden="true" />
            {selectedCategory ? (
              <>
                <Link to="/products" className="hover:underline">{t('products_page.all_products')}</Link>
                <Square fill='true' size={8} aria-hidden="true" />
                <span aria-current="page">{categoryName}</span>
              </>
            ) : (
              <span aria-current="page">{t('products_page.all_products')}</span>
            )}
          </nav>
        </div>
      </div>
      <div className="flex flex-col lg:flex-row justify-center px-4 md:px-10 lg:px-20 py-12 gap-8">
        {/* Filter Sidebar */}
        <aside className="w-full lg:w-3/12">
          <div className="bg-white sticky top-4">
            {/* Search Bar */}
            <div className=" pb-4 border-slate-100">
              <div className="relative">
                <input
                  type="text"
                  placeholder={t('products_page.search')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full py-3 px-4 pr-11 border rounded-lg border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-400 focus:bg-white transition-all rtl:pr-4 rtl:pl-11"
                />
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-primary rtl:left-auto rtl:right-3" />
              </div>
            </div>

            {/* Categories Section */}
            <div className="p-4 md:p-6 bg-light-background rounded-xl">
              <h3 className="text-lg md:text-xl font-bold text-primary border-b-2 pb-4 mb-4">
                {t('products_page.categories')}
              </h3>
              {/* Real links, so search engines can reach every category page. Picking the selected
                  category again goes back to all products, like unticking a filter. */}
              <ul className="space-y-1">
                {categories.map((category) => {
                  const selected = selectedCategory?.id === category.id;
                  return (
                    <li key={category.id}>
                      <Link
                        to={selected ? '/products' : categoryPath(category)}
                        aria-current={selected ? 'page' : undefined}
                        className="flex items-center justify-between gap-3 py-2 px-2 rounded-lg transition-all hover:bg-slate-50"
                      >
                        <span className={`text-base md:text-lg font-medium transition-colors ${selected
                          ? 'text-primary text-lg md:text-xl'
                          : 'text-slate-700'
                          }`}>
                          {tr(category, 'name')}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors ${selected
                            ? 'bg-secondary border-secondary text-white'
                            : 'border-slate-300'
                            }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Price Range Section */}
            <div className="p-4 md:p-6 mt-6 bg-light-background rounded-xl">
              <h3 className="text-lg md:text-xl font-bold border-b-2 pb-4 text-primary mb-5">
                {t('products_page.price')}
              </h3>
              <PriceFilter bounds={priceRange} value={priceFilter} onChange={setPriceFilter} loading={loading} />
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="w-full lg:w-9/12">
          <h2 className="text-2xl md:text-3xl mb-4 font-bold text-slate-800">
            {heading}
          </h2>
          <hr className="border-slate-200 mb-4" />

          {/* Wraps on phones: view buttons on one line, order and count on the next */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 my-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setMode('grid')}
                aria-label={t('products_page.view_grid')}
                className={`p-2 border-2 rounded-lg transition-colors ${mode === 'grid'
                  ? 'border-primary bg-blue-50'
                  : 'border-slate-300 hover:bg-slate-50'
                  }`}
              >
                <LayoutGrid size={24} className={`${mode === 'grid' ? 'text-primary' : 'text-slate-400'}`} />
              </button>

              <button
                onClick={() => setMode('stretch')}
                aria-label={t('products_page.view_list')}
                className={`p-2 border-2 rounded-lg transition-colors ${mode === 'stretch'
                  ? 'border-primary bg-blue-50'
                  : 'border-slate-300 hover:bg-slate-50'
                  }`}
              >
                <StretchHorizontal size={24} className={`${mode === 'stretch' ? 'text-primary' : 'text-slate-400'}`} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <SortDropdown value={sort} onChange={setSort} />
              <button className="px-4 py-2 border border-slate-300 bg-slate-50 rounded-lg flex items-center gap-2 hover:bg-slate-100 transition-colors">
                <span className="font-medium text-slate-700">{pagination?.total_items || 0}</span>
                <span className="text-slate-500 text-sm">{t('products_page.total_products')}</span>
              </button>
            </div>
          </div>


          {/* First load only; later loads keep the current results on screen, dimmed */}
          {loading && products.length === 0 && (
            <div className="flex justify-center items-center py-20">
              <Loader2 className="w-12 h-12 text-primary animate-spin" />
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="text-center py-20">
              <p className="text-red-500 text-lg">{t('common.error')}</p>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && products.length === 0 && (
            <div className="text-center py-20">
              <p className="text-slate-500 text-lg">{t('products_page.no_products')}</p>
            </div>
          )}

          {/* Products Grid/List */}
          {!error && products.length > 0 && (
            <div aria-busy={loading} className={`transition-opacity duration-200 ${loading ? 'pointer-events-none opacity-50' : ''}`}>
              {mode === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 mt-6">
                  {products.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              ) : (
                <div className="my-6">
                  {products.map((product) => (
                    <WideProductCard key={product.id} product={product} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Pagination */}
          {pagination && pagination.total_pages >= 1 && (
            <div className="flex justify-center gap-2 my-8" dir="ltr">
              {Array.from({ length: pagination.total_pages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  onClick={() => handlePageChange(page)}
                  className={`w-10 h-10 rounded-lg font-medium transition-colors ${pagination.current_page === page
                    ? 'bg-secondary text-white hover:bg-blue-600'
                    : 'border border-slate-300 text-primary hover:bg-slate-50'
                    }`}
                >
                  {page}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {/* A long buying guide: after the products, so customers reach those first */}
      {categoryDescription && (
        <section aria-label={categoryName} className="bg-light-background px-4 md:px-10 lg:px-40 py-10">
          <RichText text={categoryDescription} className="max-w-3xl text-slate-700 leading-relaxed" />
        </section>
      )}
    </>
  );
}