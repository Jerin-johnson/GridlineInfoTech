"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getAddresses } from "@/lib/api/addresses.api";
import { getCurrentUser } from "@/lib/api/auth.api";
import { ApiError } from "@/lib/api/client";
import { createCheckoutOrder, getOrderById } from "@/lib/api/orders.api";
import { getPaymentByOrder, getPaymentConfig } from "@/lib/api/payments.api";
import { useCartStore } from "@/store/cart.store";
import type { UserAddress } from "@/types/address.types";
import type { FormattedOrder, OrderPaymentMethod } from "@/types/order.types";
import type {
  CryptoPaymentConfig,
  FormattedPayment,
} from "@/types/payment.types";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ck_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useCheckout() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resumeOrderId = searchParams.get("orderId");

  const cartMode = useCartStore((s) => s.mode);
  const cartItems = useCartStore((s) => s.items);
  const cartSubtotal = useCartStore((s) => s.subtotal);
  const cartShipping = useCartStore((s) => s.estimatedShipping);
  const cartTax = useCartStore((s) => s.estimatedTax);
  const cartTotal = useCartStore((s) => s.total);
  const cartCurrency = useCartStore((s) => s.currency);
  const initForUser = useCartStore((s) => s.initForUser);
  const refreshCart = useCartStore((s) => s.refreshCart);

  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const [paymentConfig, setPaymentConfig] =
    useState<CryptoPaymentConfig | null>(null);
  const [paymentMethod, setPaymentMethod] =
    useState<OrderPaymentMethod>("crypto_wallet");
  const [notes, setNotes] = useState("");

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateIdempotencyKey(),
  );
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [activeOrder, setActiveOrder] = useState<FormattedOrder | null>(null);
  const [activePayment, setActivePayment] = useState<FormattedPayment | null>(
    null,
  );
  const [confirmed, setConfirmed] = useState(false);

  const hydrateCheckout = useCallback(
    async (isActive: () => boolean) => {
      try {
        const user = await getCurrentUser();
        if (!isActive()) return;
        if (!user) {
          router.replace("/login?redirect=%2Fcheckout");
          return;
        }

        await initForUser(user);

        const [fetchedAddresses, fetchedConfig] = await Promise.all([
          getAddresses(),
          getPaymentConfig().catch(() => null),
        ]);
        if (!isActive()) return;

        setAddresses(fetchedAddresses);
        const defaultAddr =
          fetchedAddresses.find((a) => a.isDefault) ?? fetchedAddresses[0];
        setSelectedAddressId(defaultAddr?._id ?? null);
        setPaymentConfig(fetchedConfig);

        if (resumeOrderId) {
          const existingOrder = await getOrderById(resumeOrderId);
          const existingPayment = await getPaymentByOrder(resumeOrderId).catch(
            () => null,
          );
          if (!isActive()) return;

          setActiveOrder(existingOrder);
          setActivePayment(existingPayment);

          if (
            existingOrder.paymentMethod === "cod" ||
            existingOrder.paymentStatus === "paid" ||
            existingPayment?.verificationStatus === "verified"
          ) {
            setConfirmed(true);
          }
        }
      } catch (err) {
        if (!isActive()) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login?redirect=%2Fcheckout");
          return;
        }
        setBootError(
          err instanceof Error
            ? err.message
            : "Unable to initialize checkout. Please try again.",
        );
      } finally {
        if (isActive()) setBooting(false);
      }
    },
    [initForUser, resumeOrderId, router],
  );

  const loadCheckoutContext = useCallback(async () => {
    setBooting(true);
    setBootError(null);
    await hydrateCheckout(() => true);
  }, [hydrateCheckout]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void hydrateCheckout(() => active);
    });
    return () => {
      active = false;
    };
  }, [hydrateCheckout]);

  const selectAddress = useCallback((id: string) => {
    setSelectedAddressId(id);
    setIdempotencyKey(generateIdempotencyKey());
  }, []);

  const handlePlaceOrder = useCallback(async () => {
    if (submittingOrder) return;
    if (!selectedAddressId) {
      setCheckoutError("Please select or add a delivery address.");
      return;
    }

    setSubmittingOrder(true);
    setCheckoutError(null);

    try {
      const order = await createCheckoutOrder({
        addressId: selectedAddressId,
        paymentMethod,
        notes: notes.trim() || undefined,
        idempotencyKey,
      });

      setActiveOrder(order);
      await refreshCart();
      setIdempotencyKey(generateIdempotencyKey());

      if (order.paymentMethod === "cod") {
        setConfirmed(true);
      } else {
        router.replace(`/checkout?orderId=${encodeURIComponent(order.id)}`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login?redirect=%2Fcheckout");
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setCheckoutError(
          err.message ||
            "Duplicate checkout detected. Refreshing your latest cart state.",
        );
        await refreshCart();
      } else {
        setCheckoutError(
          err instanceof Error
            ? err.message
            : "Unable to place order. Please review your bag and try again.",
        );
      }
    } finally {
      setSubmittingOrder(false);
    }
  }, [
    idempotencyKey,
    notes,
    paymentMethod,
    refreshCart,
    router,
    selectedAddressId,
    submittingOrder,
  ]);

  return {
    cartMode,
    cartItems,
    cartSubtotal,
    cartShipping,
    cartTax,
    cartTotal,
    cartCurrency,
    booting,
    bootError,
    addresses,
    setAddresses,
    selectedAddressId,
    setSelectedAddressId,
    selectAddress,
    paymentConfig,
    paymentMethod,
    setPaymentMethod,
    notes,
    setNotes,
    submittingOrder,
    checkoutError,
    activeOrder,
    setActiveOrder,
    activePayment,
    setActivePayment,
    confirmed,
    setConfirmed,
    loadCheckoutContext,
    handlePlaceOrder,
  };
}
