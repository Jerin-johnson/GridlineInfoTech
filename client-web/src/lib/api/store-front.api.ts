import { API_BASE_URL } from "@/lib/api/axios-instance";
import type {
  BrandsResponse,
  CatalogBrand,
  CatalogCategory,
  CatalogProduct,
  CategoriesResponse,
  PaginatedProductsResponse,
} from "@/types/catalog.types";
import type {
  BrandSummary,
  CategorySummary,
  LandingPageData,
  ProductSummary,
} from "@/types/store-front.types";

const LANDING_REVALIDATE_SECONDS = 60;

function toConciseTagline(description?: string): string {
  const cleaned = description?.trim();
  if (!cleaned) return "";

  const firstClause = cleaned.split(/[,.;—–-]/)[0]?.trim() ?? cleaned;
  const words = firstClause.split(/\s+/);
  const picked: string[] = [];

  for (const word of words) {
    const candidate = [...picked, word].join(" ");
    if (picked.length >= 2 && (picked.length >= 3 || candidate.length > 26)) {
      break;
    }
    picked.push(word);
  }

  return picked.join(" ");
}

function mapBrand(brand: CatalogBrand): BrandSummary | null {
  if (!brand?._id || !brand?.name || !brand?.slug) return null;
  return {
    id: brand._id,
    name: brand.name,
    slug: brand.slug,
    tagline: toConciseTagline(brand.description),
  };
}

function mapCategory(category: CatalogCategory): CategorySummary | null {
  const image = category?.image?.trim();
  if (!category?._id || !category?.name || !category?.slug || !image) {
    return null;
  }
  return {
    id: category._id,
    name: category.name,
    slug: category.slug,
    description: category.description?.trim() ?? "",
    image,
    productCount: 0,
  };
}

function formatCompatibility(product: CatalogProduct): string {
  const first = product.compatibility?.[0];
  if (!first?.make || !first?.model) return "";
  if (first.yearFrom && first.yearTo) {
    return `${first.make} ${first.model} (${first.yearFrom}–${first.yearTo})`;
  }
  return `${first.make} ${first.model}`;
}

function mapProduct(product: CatalogProduct): ProductSummary | null {
  if (!product?._id || !product?.name || !product?.slug || !product?.sku) {
    return null;
  }

  const primaryImage = product.images?.find((img) => img.isPrimary);
  const imageUrl =
    primaryImage?.url?.trim() || product.images?.[0]?.url?.trim() || "";

  const brandName =
    typeof product.brand === "object" && product.brand !== null
      ? product.brand.name
      : "";
  const categoryName =
    typeof product.category === "object" && product.category !== null
      ? product.category.name
      : "";

  const availableStock =
    typeof product.availableStock === "number"
      ? product.availableStock
      : Math.max(0, (product.stock ?? 0) - (product.reservedStock ?? 0));

  const priceInDollars =
    typeof product.price === "number" ? Math.round(product.price / 100) : 0;

  return {
    id: product._id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    brandName,
    categoryName,
    price: priceInDollars,
    stock: availableStock,
    image: imageUrl,
    fitment: formatCompatibility(product),
  };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      next: { revalidate: LANDING_REVALIDATE_SECONDS },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getLandingPageData(): Promise<LandingPageData> {
  const [brandsPayload, categoriesPayload, productsPayload] = await Promise.all([
    fetchJson<BrandsResponse>(`${API_BASE_URL}/brands?status=active&limit=5`),
    fetchJson<CategoriesResponse>(
      `${API_BASE_URL}/categories?status=active&limit=5`,
    ),
    fetchJson<PaginatedProductsResponse>(
      `${API_BASE_URL}/products?isFeatured=true&limit=4`,
    ),
  ]);

  const brands = Array.isArray(brandsPayload?.data)
    ? brandsPayload.data
        .map(mapBrand)
        .filter((item): item is BrandSummary => item !== null)
    : [];

  const categories = Array.isArray(categoriesPayload?.data)
    ? categoriesPayload.data
        .map(mapCategory)
        .filter((item): item is CategorySummary => item !== null)
    : [];

  const featuredProducts = Array.isArray(productsPayload?.data)
    ? productsPayload.data
        .map(mapProduct)
        .filter((item): item is ProductSummary => item !== null)
    : [];

  return {
    brands,
    categories,
    featuredProducts,
  };
}
