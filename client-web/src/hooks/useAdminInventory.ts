"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDebounce } from "@/hooks/useDebounce";
import {
  adjustAdminInventory,
  getAdminInventory,
  getAdminInventoryMovements,
  type AdminInventoryItem,
  type AdminInventoryMovement,
  type AdminInventorySummary,
  type InventoryMovementType,
  type InventoryStockStatus,
} from "@/lib/api/admin-inventory.api";
import { ApiError } from "@/lib/api/client";

export type InventorySortField =
  | "updatedAt"
  | "availableStock"
  | "stock"
  | "reservedStock"
  | "name"
  | "sku";

export function useAdminInventory() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<"stock" | "movements">("stock");

  const initialPage = Math.max(1, Number(searchParams.get("page")) || 1);
  const initialSearch = searchParams.get("search") || "";
  const [searchInput, setSearchInput] = useState(initialSearch);
  const debouncedSearch = useDebounce(searchInput.trim(), 350);

  const [stockStatus, setStockStatus] = useState<"all" | InventoryStockStatus>(
    (searchParams.get("stockStatus") || "all") as "all" | InventoryStockStatus,
  );
  const [sortBy, setSortBy] = useState<InventorySortField>(
    (searchParams.get("sortBy") || "updatedAt") as InventorySortField,
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">(
    (searchParams.get("sortOrder") || "desc") as "asc" | "desc",
  );
  const [page, setPage] = useState(initialPage);
  const limit = 15;

  const [items, setItems] = useState<AdminInventoryItem[]>([]);
  const [meta, setMeta] = useState({
    page: initialPage,
    limit,
    total: 0,
    totalPages: 0,
  });
  const [summary, setSummary] = useState<AdminInventorySummary>({
    totalProducts: 0,
    totalStockUnits: 0,
    totalAvailableStock: 0,
    totalReservedStock: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Adjustment modal state
  const [adjustTarget, setAdjustTarget] = useState<AdminInventoryItem | null>(
    null,
  );
  const [adjustType, setAdjustType] = useState<"increase" | "decrease">(
    "increase",
  );
  const [adjustQty, setAdjustQty] = useState("1");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);

  // Movement history state
  const [movements, setMovements] = useState<AdminInventoryMovement[]>([]);
  const [movementsMeta, setMovementsMeta] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });
  const [movementsPage, setMovementsPage] = useState(1);
  const [movementProductFilter, setMovementProductFilter] = useState<
    string | undefined
  >(undefined);
  const [movementTypeFilter, setMovementTypeFilter] = useState<
    InventoryMovementType | ""
  >("");
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [movementsError, setMovementsError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const movementSeqRef = useRef(0);
  const prevSearchRef = useRef(initialSearch.trim());

  useEffect(() => {
    if (debouncedSearch !== prevSearchRef.current) {
      prevSearchRef.current = debouncedSearch;
      setPage(1);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (page > 1) params.set("page", String(page));
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (stockStatus !== "all") params.set("stockStatus", stockStatus);
    if (sortBy !== "updatedAt") params.set("sortBy", sortBy);
    if (sortOrder !== "desc") params.set("sortOrder", sortOrder);
    const qs = params.toString();
    router.replace(qs ? `/admin/inventory?${qs}` : "/admin/inventory", {
      scroll: false,
    });
  }, [debouncedSearch, page, router, sortBy, sortOrder, stockStatus]);

  const fetchInventory = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const res = await getAdminInventory({
        page,
        limit,
        search: debouncedSearch || undefined,
        stockStatus,
        sortBy,
        sortOrder,
      });
      if (seq !== requestSeqRef.current) return;
      if (
        res.data.length === 0 &&
        page > 1 &&
        res.meta.totalPages > 0 &&
        page > res.meta.totalPages
      ) {
        setPage(res.meta.totalPages);
        return;
      }
      setItems(res.data);
      setMeta(res.meta);
      setSummary(res.summary);
      setError(null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/admin/login?redirect=%2Fadmin%2Finventory");
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        router.replace("/admin/unauthorized");
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Unable to load inventory.",
      );
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [debouncedSearch, page, router, sortBy, sortOrder, stockStatus]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchInventory();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchInventory]);

  useEffect(() => {
    if (activeTab !== "movements") return;
    const seq = ++movementSeqRef.current;
    getAdminInventoryMovements({
      page: movementsPage,
      limit: 20,
      productId: movementProductFilter,
      type: movementTypeFilter || undefined,
    })
      .then((res) => {
        if (seq !== movementSeqRef.current) return;
        setMovements(res.data);
        setMovementsMeta(res.meta);
        setMovementsError(null);
      })
      .catch((err) => {
        if (seq !== movementSeqRef.current) return;
        setMovementsError(
          err instanceof ApiError
            ? err.message
            : "Unable to load inventory movements.",
        );
      })
      .finally(() => {
        if (seq === movementSeqRef.current) setMovementsLoading(false);
      });
  }, [activeTab, movementProductFilter, movementTypeFilter, movementsPage]);

  const openAdjustModal = useCallback((item: AdminInventoryItem) => {
    setAdjustTarget(item);
    setAdjustType("increase");
    setAdjustQty("1");
    setAdjustReason("");
    setAdjustError(null);
  }, []);

  const parsedQty = Number(adjustQty);
  const validQty = Number.isInteger(parsedQty) && parsedQty >= 1;
  const previewStock = adjustTarget
    ? adjustType === "increase"
      ? adjustTarget.stock + (validQty ? parsedQty : 0)
      : adjustTarget.stock - (validQty ? parsedQty : 0)
    : 0;
  const previewAvailable = adjustTarget
    ? previewStock - adjustTarget.reservedStock
    : 0;

  const handleAdjustSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (!adjustTarget || adjusting) return;
      setAdjustError(null);

      if (!validQty) {
        setAdjustError("Quantity must be a positive whole integer.");
        return;
      }
      if (!adjustReason.trim()) {
        setAdjustError("Please provide a reason for this stock adjustment.");
        return;
      }
      if (
        adjustType === "decrease" &&
        adjustTarget.stock - parsedQty < adjustTarget.reservedStock
      ) {
        setAdjustError(
          `Cannot decrease below reserved stock (${adjustTarget.reservedStock}).`,
        );
        return;
      }

      setAdjusting(true);
      try {
        const res = await adjustAdminInventory(adjustTarget._id, {
          type: adjustType,
          quantity: parsedQty,
          reason: adjustReason.trim(),
        });
        setFeedback(
          `Updated ${res.product.name} (${res.product.sku}): total stock ${res.product.stock}, available ${res.product.availableStock}.`,
        );
        setAdjustTarget(null);
        setLoading(true);
        await fetchInventory();
      } catch (err) {
        setAdjustError(
          err instanceof ApiError
            ? err.message
            : "Unable to complete stock adjustment.",
        );
      } finally {
        setAdjusting(false);
      }
    },
    [adjustReason, adjustTarget, adjustType, adjusting, fetchInventory, parsedQty, validQty],
  );

  const clearFilters = useCallback(() => {
    setSearchInput("");
    prevSearchRef.current = "";
    setStockStatus("all");
    setSortBy("updatedAt");
    setSortOrder("desc");
    setPage(1);
    setLoading(true);
  }, []);

  const hasActiveFilters = Boolean(
    debouncedSearch || stockStatus !== "all" || sortBy !== "updatedAt",
  );

  return {
    activeTab,
    setActiveTab,
    searchInput,
    setSearchInput,
    stockStatus,
    setStockStatus,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    page,
    setPage,
    items,
    meta,
    summary,
    loading,
    setLoading,
    error,
    setError,
    feedback,
    setFeedback,
    adjustTarget,
    setAdjustTarget,
    adjustType,
    setAdjustType,
    adjustQty,
    setAdjustQty,
    adjustReason,
    setAdjustReason,
    adjustError,
    adjusting,
    validQty,
    previewStock,
    previewAvailable,
    movements,
    movementsMeta,
    movementsPage,
    setMovementsPage,
    movementProductFilter,
    setMovementProductFilter,
    movementTypeFilter,
    setMovementTypeFilter,
    movementsLoading,
    setMovementsLoading,
    movementsError,
    fetchInventory,
    openAdjustModal,
    handleAdjustSubmit,
    clearFilters,
    hasActiveFilters,
  };
}
