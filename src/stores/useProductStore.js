import { create } from 'zustand';
import { getProducts, getProduct, getBestSellingProducts } from '@/api/products.api';

// Filters change faster than the API answers (dragging the price, typing a search). Only the answer to
// the latest request may land, or an older one arriving late would replace the newer results.
let latestListRequest = 0;

export const useProductStore = create((set) => ({
    products: [],
    pagination: null,
    // Lowest and highest price of what the filters other than price match ({ min, max } in pounds).
    priceRange: null,
    selectedProduct: null,
    bestSellingProducts: [],
    loading: false,
    error: null,

    fetchProducts: async (params = {}) => {
        const request = ++latestListRequest;
        set({ loading: true, error: null });
        try {
            const response = await getProducts(params);
            if (request !== latestListRequest) return;
            const resData = response.data.data;

            // Extract from standard items/pagination structure
            const items = resData?.items || (Array.isArray(resData) ? resData : []);
            const pagination = resData?.pagination || response.data.pagination;

            set({
                products: items,
                pagination: pagination || null,
                priceRange: resData?.price_range ?? null,
            });
        } catch (error) {
            if (request !== latestListRequest) return;
            set({ error: error.message });
            console.error('Error fetching products:', error);
        } finally {
            if (request === latestListRequest) set({ loading: false });
        }
    },

    fetchProductById: async (id) => {
        set({ loading: true, error: null });
        try {
            const response = await getProduct(id);
            const productData = response.data.data;
            set({ selectedProduct: productData });
        } catch (error) {
            set({ error: error.message });
            console.error('Error fetching product:', error);
        } finally {
            set({ loading: false });
        }
    },

    fetchBestSellingProducts: async () => {
        set({ loading: true, error: null });
        try {
            const response = await getBestSellingProducts();
            const resData = response.data.data;
            const items = resData?.items || (Array.isArray(resData) ? resData : []);
            set({ bestSellingProducts: items });
        } catch (error) {
            set({ error: error.message });
            console.error('Error fetching best selling products:', error);
        } finally {
            set({ loading: false });
        }
    },

    clearSelectedProduct: () => set({ selectedProduct: null })
}));
