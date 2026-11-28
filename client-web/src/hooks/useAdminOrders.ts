"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDebounce } from "@/hooks/useDebounce";
import { getAdminOrders } from "@/lib/api/admin-orders.api";
import { ApiError } from "@/lib/api/client";
import type {
  FormattedOrder,
  OrderFulfilmentStatus,
  OrderPaymentStatus,
} from "@/types/order.types";

export const ADMIN_ORDERS_LIMIT_OPTIONS = [10, 20, 50] as const;
export type AdminOrdersLimit = (typeof ADMIN_ORDERS_LIMIT_OPTIONS)[number];

export function useAdminOrders() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialPage = Math.max(1, Number(searchParams.get("page")) || 1);
  const initialLimit = ADMIN_ORDERS_LIMIT_OPTIONS.includes(
    Number(searchParams.get("limit")) as AdminOrdersLimit,
  )
    ? (Number(searchParams.get("limit")) as AdminOrdersLimit)
    : 10;
  const initialSearch = searchParams.get("search") || "";
  const initialFulfilment = (searchParams.get("fulfilmentStatus") || "") as
    | ""
    | OrderFulfilmentStatus;
  const initialPayment = (searchParams.get("paymentStatus") || "") as
    | ""
    | OrderPaymentStatus;

  const [searchInput, setSearchInput] = useState(initialSearch);
  const debouncedRawSearch = useDebounce(searchInput.trim(), 350);
  const [fulfilmentStatus, setFulfilmentStatus] = useState<
    "" | OrderFulfilmentStatus
  >(initialFulfilment);
  const [paymentStatus, setPaymentStatus] = useState<"" | OrderPaymentStatus>(
    initialPayment,
  );
  const [page, setPage] = useState(initialPage);
  const [limit, setLimit] = useState<AdminOrdersLimit>(initialLimit);

  const [orders, setOrders] = useState<FormattedOrder[]>([]);
  const [meta, setMeta] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }>({
    page: initialPage,
    limit: initialLimit,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const prevSearchRef = useRef(initialSearch.trim());

  // Reset to page 1 when debounced search changes
  useEffect(() => {
    if (debouncedRawSearch !== prevSearchRef.current) {
      prevSearchRef.current = debouncedRawSearch;
      setPage(1);
    }
  }, [debouncedRawSearch]);

  // Sync query params to URL cleanly
  useEffect(() => {
    const params = new URLSearchParams();
    if (page > 1) params.set("page", String(page));
    if (limit !== 10) params.set("limit", String(limit));
    if (debouncedRawSearch) params.set("search", debouncedRawSearch);
    if (fulfilmentStatus) params.set("fulfilmentStatus", fulfilmentStatus);
    if (paymentStatus) params.set("paymentStatus", paymentStatus);

    const qs = params.toString();
    router.replace(qs ? `/admin/orders?${qs}` : "/admin/orders", {
      scroll: false,
    });
  }, [debouncedRawSearch, fulfilmentStatus, limit, page, paymentStatus, router]);

  const fetchOrders = useCallback(() => {
    const seq = ++requestSeqRef.current;

    getAdminOrders({
      page,
      limit,
      search: debouncedRawSearch || undefined,
      fulfilmentStatus: fulfilmentStatus || undefined,
      paymentStatus: paymentStatus || undefined,
    })
      .then((res) => {
        if (seq !== requestSeqRef.current) return;
        const nextMeta = res.meta ?? {
          page,
          limit,
          total: 0,
          totalPages: 0,
        };
        if (
          (res.data ?? []).length === 0 &&
          page > 1 &&
          nextMeta.totalPages > 0 &&
          page > nextMeta.totalPages
        ) {
          setPage(nextMeta.totalPages);
          return;
        }
        setOrders(res.data ?? []);
        setMeta(nextMeta);
        setError(null);
      })
      .catch((err) => {
        if (seq !== requestSeqRef.current) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/admin/login?redirect=%2Fadmin%2Forders");
          return;
        }
        if (err instanceof ApiError && err.status === 403) {
          router.replace("/admin/unauthorized");
          return;
        }
        setError(
          err instanceof ApiError
            ? err.message
            : "Unable to load orders. Please try again.",
        );
      })
      .finally(() => {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      });
  }, [debouncedRawSearch, fulfilmentStatus, limit, page, paymentStatus, router]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleRetry = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchOrders();
  }, [fetchOrders]);

  const handleClearFilters = useCallback(() => {
    setSearchInput("");
    prevSearchRef.current = "";
    setFulfilmentStatus("");
    setPaymentStatus("");
    setPage(1);
    setLoading(true);
  }, []);

  return {
    searchInput,
    setSearchInput,
    debouncedSearch: debouncedRawSearch,
    fulfilmentStatus,
    setFulfilmentStatus,
    paymentStatus,
    setPaymentStatus,
    page,
    setPage,
    limit,
    setLimit,
    orders,
    meta,
    loading,
    setLoading,
    error,
    handleRetry,
    handleClearFilters,
  };
}
