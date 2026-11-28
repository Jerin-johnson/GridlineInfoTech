"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatUnits } from "viem";
import { useEvmWallet, type WalletBalanceCheck } from "@/hooks/useEvmWallet";
import { ApiError } from "@/lib/api/client";
import { getOrderById } from "@/lib/api/orders.api";
import {
  getPaymentByOrder,
  initiatePayment,
  verifyPayment,
} from "@/lib/api/payments.api";
import type { FormattedOrder } from "@/types/order.types";
import type {
  CryptoPaymentConfig,
  FormattedPayment,
  PaymentVerificationStatus,
} from "@/types/payment.types";

export const TERMINAL_FAILED_STATUSES = new Set<PaymentVerificationStatus>([
  "underpaid",
  "overpaid",
  "wrong_token",
  "wrong_network",
  "reverted",
  "expired",
  "failed",
]);

const POLL_INTERVAL_MS = 4000;
export const MAX_POLL_ATTEMPTS = 30;

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

interface UseCryptoPaymentParams {
  order: FormattedOrder;
  config: CryptoPaymentConfig;
  initialPayment?: FormattedPayment | null;
  onOrderPaid: (order: FormattedOrder, payment: FormattedPayment) => void;
}

export function useCryptoPayment({
  order,
  config,
  initialPayment = null,
  onOrderPaid,
}: UseCryptoPaymentParams) {
  const wallet = useEvmWallet(config.chainId);
  const [payment, setPayment] = useState<FormattedPayment | null>(
    initialPayment,
  );
  const [balances, setBalances] = useState<WalletBalanceCheck | null>(null);
  const [phaseError, setPhaseError] = useState<string | null>(null);
  const [isInitiating, setIsInitiating] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [pollLimitReached, setPollLimitReached] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const parsedExpiresAtMs = order.paymentExpiresAt
    ? new Date(order.paymentExpiresAt).getTime()
    : NaN;
  const expiresAtMs = Number.isNaN(parsedExpiresAtMs)
    ? null
    : parsedExpiresAtMs;

  useEffect(() => {
    if (expiresAtMs === null) return;
    if (Date.now() >= expiresAtMs) return;

    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= expiresAtMs) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAtMs]);

  const isReservationExpired =
    order.paymentStatus === "expired" ||
    (expiresAtMs !== null && nowMs >= expiresAtMs);
  const remainingSeconds =
    expiresAtMs !== null
      ? Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000))
      : null;

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollAttemptsRef = useRef(0);
  const initiateInFlightRef = useRef(false);
  const verifyInFlightRef = useRef(false);
  const onOrderPaidRef = useRef(onOrderPaid);

  useEffect(() => {
    onOrderPaidRef.current = onOrderPaid;
  }, [onOrderPaid]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  const handlePaymentUpdate = useCallback(
    async (latest: FormattedPayment) => {
      setPayment(latest);

      if (latest.verificationStatus === "verified") {
        stopPolling();
        setPollLimitReached(false);
        const refreshedOrder = await getOrderById(order.id).catch(() => order);
        onOrderPaidRef.current(refreshedOrder, latest);
        return;
      }

      if (TERMINAL_FAILED_STATUSES.has(latest.verificationStatus)) {
        stopPolling();
        setPollLimitReached(false);
        setPhaseError(
          latest.failureReason ||
            `Payment verification failed (${latest.verificationStatus.replace("_", " ")}).`,
        );
      }
    },
    [order, stopPolling],
  );

  // Reconcile unresolved transaction via idempotent POST /payments/verify with bounded polling
  useEffect(() => {
    if (
      !payment?.transactionHash ||
      payment.verificationStatus === "verified" ||
      TERMINAL_FAILED_STATUSES.has(payment.verificationStatus) ||
      pollLimitReached
    ) {
      return;
    }

    const txHash = payment.transactionHash;
    const attemptWallet = payment.walletAddress || wallet.address || "";
    const attemptChain = payment.chainId || config.chainId;
    if (!attemptWallet) return;

    stopPolling();
    pollAttemptsRef.current = 0;

    const runVerifyTick = async () => {
      if (verifyInFlightRef.current) return;
      if (pollAttemptsRef.current >= MAX_POLL_ATTEMPTS) {
        stopPolling();
        setPollLimitReached(true);
        return;
      }

      verifyInFlightRef.current = true;
      pollAttemptsRef.current += 1;

      try {
        const reconciled = await verifyPayment({
          orderId: order.id,
          transactionHash: txHash,
          walletAddress: attemptWallet,
          chainId: attemptChain,
        });
        await handlePaymentUpdate(reconciled);
      } catch (err) {
        if (err instanceof ApiError && err.status === 400) {
          const latest = await getPaymentByOrder(order.id).catch(() => null);
          if (latest) {
            await handlePaymentUpdate(latest);
          } else {
            stopPolling();
            setPhaseError(err.message);
          }
        }
      } finally {
        verifyInFlightRef.current = false;
      }
    };

    pollTimerRef.current = setInterval(() => {
      void runVerifyTick();
    }, POLL_INTERVAL_MS);

    return () => stopPolling();
  }, [
    config.chainId,
    handlePaymentUpdate,
    order.id,
    payment?.chainId,
    payment?.transactionHash,
    payment?.verificationStatus,
    payment?.walletAddress,
    pollLimitReached,
    stopPolling,
    wallet.address,
  ]);

  const ensureInitiated = useCallback(
    async (
      walletAddr: string,
      activeChainId: number,
    ): Promise<FormattedPayment | null> => {
      if (activeChainId !== config.chainId || initiateInFlightRef.current) {
        return null;
      }
      initiateInFlightRef.current = true;
      setIsInitiating(true);
      setPhaseError(null);
      try {
        const initiated = await initiatePayment({
          orderId: order.id,
          walletAddress: walletAddr,
          chainId: activeChainId,
        });
        setPayment(initiated);
        setPollLimitReached(false);
        return initiated;
      } catch (err) {
        setPhaseError(
          err instanceof ApiError
            ? err.message
            : "Unable to prepare crypto payment.",
        );
        return null;
      } finally {
        initiateInFlightRef.current = false;
        setIsInitiating(false);
      }
    },
    [config.chainId, order.id],
  );

  // Auto-initiate only when no payment attempt exists yet
  useEffect(() => {
    if (
      !wallet.address ||
      wallet.chainId !== config.chainId ||
      payment ||
      isInitiating ||
      initiateInFlightRef.current
    ) {
      return;
    }

    void ensureInitiated(wallet.address, wallet.chainId);
  }, [
    config.chainId,
    ensureInitiated,
    isInitiating,
    payment,
    wallet.address,
    wallet.chainId,
  ]);

  // Fetch SepoliaETH and USDC balances when wallet is connected on target network
  useEffect(() => {
    if (!wallet.address || wallet.chainId !== config.chainId) {
      return;
    }

    let active = true;
    wallet
      .checkBalances({
        address: wallet.address,
        tokenAddress: payment?.tokenAddress || config.tokenAddress,
        tokenDecimals: config.tokenDecimals,
        requiredUnits: payment?.expectedAmount,
      })
      .then((res) => {
        if (active) setBalances(res);
      })
      .catch(() => {
        // Non-blocking UI balance preview
      });

    return () => {
      active = false;
    };
  }, [
    config.chainId,
    config.tokenAddress,
    config.tokenDecimals,
    payment?.expectedAmount,
    payment?.tokenAddress,
    wallet,
    wallet.address,
    wallet.chainId,
  ]);

  const handlePayNow = async (forceNewAttempt = false) => {
    if (isTransferring || isVerifying || isInitiating || !wallet.address) {
      return;
    }
    if (
      isReservationExpired ||
      (expiresAtMs !== null && Date.now() >= expiresAtMs)
    ) {
      setNowMs(Date.now());
      setPhaseError(
        "Payment reservation window has expired. Please place a new order to continue.",
      );
      return;
    }
    if (wallet.chainId !== config.chainId) {
      setPhaseError(
        `Please switch your wallet to ${config.network} (Chain ID ${config.chainId}).`,
      );
      return;
    }

    setPhaseError(null);
    let activePayment = payment;

    if (!activePayment || forceNewAttempt) {
      activePayment = await ensureInitiated(wallet.address, wallet.chainId);
      if (!activePayment) return;
      if (
        activePayment.transactionHash &&
        (activePayment.verificationStatus === "confirming" ||
          activePayment.verificationStatus === "pending")
      ) {
        return;
      }
    }

    setIsTransferring(true);
    let txHash: string;
    try {
      txHash = await wallet.sendPaymentTransaction({
        from: wallet.address,
        to: activePayment.destinationAddress,
        amountUnits: activePayment.expectedAmount,
        tokenAddress: activePayment.tokenAddress || config.tokenAddress,
        tokenDecimals: activePayment.tokenDecimals || config.tokenDecimals,
        tokenSymbol: activePayment.token || config.token,
        chainId: config.chainId,
      });
    } catch (err) {
      setIsTransferring(false);
      setPhaseError(
        err instanceof Error
          ? err.message
          : "Transaction was cancelled or failed in wallet.",
      );
      return;
    }

    setIsTransferring(false);
    setIsVerifying(true);
    setPollLimitReached(false);

    try {
      const verified = await verifyPayment({
        orderId: order.id,
        transactionHash: txHash,
        walletAddress: wallet.address,
        chainId: wallet.chainId,
      });
      await handlePaymentUpdate(verified);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const latest = await getPaymentByOrder(order.id).catch(() => null);
        if (latest) {
          await handlePaymentUpdate(latest);
        } else {
          setPhaseError(err.message);
        }
      } else {
        setPhaseError(
          err instanceof ApiError
            ? err.message
            : `Transaction ${txHash} was broadcast, but verification timed out. Click Refresh Verification to reconcile.`,
        );
        setPayment((prev) =>
          prev
            ? {
                ...prev,
                transactionHash: txHash,
                verificationStatus: "confirming",
              }
            : prev,
        );
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleManualVerifyRefresh = async () => {
    if (verifyInFlightRef.current || isVerifying) return;

    const txHash = payment?.transactionHash;
    const attemptWallet = payment?.walletAddress || wallet.address;
    const attemptChain = payment?.chainId || wallet.chainId || config.chainId;

    if (!txHash || !attemptWallet) {
      const latest = await getPaymentByOrder(order.id).catch(() => null);
      if (latest) await handlePaymentUpdate(latest);
      return;
    }

    verifyInFlightRef.current = true;
    setIsVerifying(true);
    setPhaseError(null);
    setPollLimitReached(false);
    pollAttemptsRef.current = 0;

    try {
      const latest = await verifyPayment({
        orderId: order.id,
        transactionHash: txHash,
        walletAddress: attemptWallet,
        chainId: attemptChain,
      });
      await handlePaymentUpdate(latest);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const latest = await getPaymentByOrder(order.id).catch(() => null);
        if (latest) {
          await handlePaymentUpdate(latest);
        } else {
          setPhaseError(err.message);
        }
      } else {
        setPhaseError(
          err instanceof ApiError
            ? err.message
            : "Unable to refresh verification status.",
        );
      }
    } finally {
      verifyInFlightRef.current = false;
      setIsVerifying(false);
    }
  };

  const isWrongNetwork =
    Boolean(wallet.address) &&
    wallet.chainId !== null &&
    wallet.chainId !== config.chainId;

  const formattedTokenAmount = payment?.expectedAmount
    ? formatUnits(BigInt(payment.expectedAmount), config.tokenDecimals)
    : null;

  const destination = payment?.destinationAddress || config.destinationAddress;
  const isTerminalRejected = Boolean(
    payment && TERMINAL_FAILED_STATUSES.has(payment.verificationStatus),
  );
  const isAwaitingConfirmations =
    Boolean(payment?.transactionHash) &&
    (payment?.verificationStatus === "pending" ||
      payment?.verificationStatus === "confirming");

  return {
    wallet,
    payment,
    balances,
    phaseError,
    isInitiating,
    isTransferring,
    isVerifying,
    pollLimitReached,
    isReservationExpired,
    remainingSeconds,
    isWrongNetwork,
    formattedTokenAmount,
    destination,
    isTerminalRejected,
    isAwaitingConfirmations,
    handlePayNow,
    handleManualVerifyRefresh,
  };
}
