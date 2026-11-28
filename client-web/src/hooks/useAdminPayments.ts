"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDebounce } from "@/hooks/useDebounce";
import {
  getAdminPaymentById,
  getAdminPayments,
  getAdminPaymentsSummary,
  type AdminPaymentDetail,
  type AdminPaymentsSummary,
  type AdminPaymentStatusFilter,
  type AdminPaymentTransactionItem,
} from "@/lib/api/admin-payments.api";
import { ApiError } from "@/lib/api/client";

export function useAdminPayments() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialPage = Math.max(1, Number(searchParams.get("page")) || 1);
  const initialSearch = searchParams.get("search") || "";
  const [searchInput, setSearchInput] = useState(initialSearch);
  const debouncedSearch = useDebounce(searchInput.trim(), 350);

  const [statusFilter, setStatusFilter] = useState<AdminPaymentStatusFilter>(
    (searchParams.get("status") || "all") as AdminPaymentStatusFilter,
  );
  const [methodFilter, setMethodFilter] = useState<
    "all" | "crypto_wallet" | "cod"
  >(
    (searchParams.get("paymentMethod") || "all") as
      | "all"
      | "crypto_wallet"
      | "cod",
  );
  const [dateFrom, setDateFrom] = useState(searchParams.get("dateFrom") || "");
  const [dateTo, setDateTo] = useState(searchParams.get("dateTo") || "");
  const [page, setPage] = useState(initialPage);
  const limit = 15;

  const [summary, setSummary] = useState<AdminPaymentsSummary>({
    collectedRevenue: 0,
    successfulPayments: 0,
    pendingPayments: 0,
    failedExpiredPayments: 0,
    cryptoRevenue: 0,
    codCollected: 0,
  });
  const [transactions, setTransactions] = useState<
    AdminPaymentTransactionItem[]
  >([]);
  const [meta, setMeta] = useState({
    page: initialPage,
    limit,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payment details modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] =
    useState<AdminPaymentDetail | null>(null);

  const requestSeqRef = useRef(0);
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
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (methodFilter !== "all") params.set("paymentMethod", methodFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    const qs = params.toString();
    router.replace(qs ? `/admin/payments?${qs}` : "/admin/payments", {
      scroll: false,
    });
  }, [
    dateFrom,
    dateTo,
    debouncedSearch,
    methodFilter,
    page,
    router,
    statusFilter,
  ]);

  const fetchPayments = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const [summaryRes, listRes] = await Promise.all([
        getAdminPaymentsSummary(),
        getAdminPayments({
          page,
          limit,
          search: debouncedSearch || undefined,
          status: statusFilter,
          paymentMethod: methodFilter,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        }),
      ]);
      if (seq !== requestSeqRef.current) return;
      if (
        listRes.data.length === 0 &&
        page > 1 &&
        listRes.meta.totalPages > 0 &&
        page > listRes.meta.totalPages
      ) {
        setPage(listRes.meta.totalPages);
        return;
      }
      setSummary(summaryRes);
      setTransactions(listRes.data);
      setMeta(listRes.meta);
      setError(null);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/admin/login?redirect=%2Fadmin%2Fpayments");
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        router.replace("/admin/unauthorized");
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Unable to load payments.",
      );
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [
    dateFrom,
    dateTo,
    debouncedSearch,
    methodFilter,
    page,
    router,
    statusFilter,
  ]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchPayments();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchPayments]);

  const openDetailModal = useCallback(async (transactionId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setSelectedDetail(null);
    try {
      const detail = await getAdminPaymentById(transactionId);
      setSelectedDetail(detail);
    } catch (err) {
      setDetailError(
        err instanceof ApiError
          ? err.message
          : "Unable to load payment details.",
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const clearFilters = useCallback(() => {
    setSearchInput("");
    prevSearchRef.current = "";
    setStatusFilter("all");
    setMethodFilter("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
    setLoading(true);
  }, []);

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      statusFilter !== "all" ||
      methodFilter !== "all" ||
      dateFrom ||
      dateTo,
  );

  return {
    searchInput,
    setSearchInput,
    debouncedSearch,
    statusFilter,
    setStatusFilter,
    methodFilter,
    setMethodFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    page,
    setPage,
    summary,
    transactions,
    meta,
    loading,
    setLoading,
    error,
    setError,
    detailOpen,
    setDetailOpen,
    detailLoading,
    detailError,
    selectedDetail,
    fetchPayments,
    openDetailModal,
    clearFilters,
    hasActiveFilters,
  };
}
