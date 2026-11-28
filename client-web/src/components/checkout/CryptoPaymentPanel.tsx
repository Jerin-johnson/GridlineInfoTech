"use client";

import { useState } from "react";
import {
  Wallet,
  AlertCircle,
  Check,
  Copy,
  RefreshCw,
  Loader2,
} from "lucide-react";
import {
  formatCountdown,
  MAX_POLL_ATTEMPTS,
  useCryptoPayment,
} from "@/hooks/useCryptoPayment";
import type { FormattedOrder } from "@/types/order.types";
import type {
  CryptoPaymentConfig,
  FormattedPayment,
} from "@/types/payment.types";

interface CryptoPaymentPanelProps {
  order: FormattedOrder;
  config: CryptoPaymentConfig;
  initialPayment?: FormattedPayment | null;
  onOrderPaid: (order: FormattedOrder, payment: FormattedPayment) => void;
}

export function CryptoPaymentPanel({
  order,
  config,
  initialPayment = null,
  onOrderPaid,
}: CryptoPaymentPanelProps) {
  const [copied, setCopied] = useState(false);
  const {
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
  } = useCryptoPayment({ order, config, initialPayment, onOrderPaid });

  const handleCopyAddress = async () => {
    if (!destination) return;
    await navigator.clipboard.writeText(destination);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section
      aria-labelledby="crypto-payment-heading"
      className="border border-white/10 bg-[#0D0D0F] p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <p className="text-[10px] tracking-[0.22em] uppercase text-[#A1A1AA]">
            On-Chain Settlement · {order.orderNumber}
            {payment ? ` · Attempt #${payment.attemptNumber}` : ""}
          </p>
          <h2
            id="crypto-payment-heading"
            className="font-serif text-2xl font-normal text-[#F5F5F3]"
          >
            Crypto Wallet Payment
          </h2>
        </div>

        {wallet.address ? (
          <div className="flex items-center gap-3 border border-white/15 bg-[#141417] px-3.5 py-2">
            <span className="w-2 h-2 bg-emerald-500" aria-hidden="true" />
            {wallet.connectorName && (
              <span className="text-[10px] tracking-[0.14em] uppercase text-[#A1A1AA]">
                {wallet.connectorName}
              </span>
            )}
            <span className="text-xs text-[#F5F5F3] tabular-nums">
              {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
            </span>
            <button
              type="button"
              onClick={() => void wallet.disconnect()}
              className="text-[10px] tracking-[0.18em] uppercase text-[#A1A1AA] hover:text-[#F5F5F3] cursor-pointer"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void wallet.connect()}
            disabled={wallet.isConnecting}
            className="inline-flex items-center gap-2 bg-[#F5F5F3] text-[#080808] px-5 py-2.5 text-[11px] tracking-[0.2em] uppercase font-medium hover:bg-white transition-colors cursor-pointer min-h-[44px] disabled:opacity-60"
          >
            <Wallet className="w-4 h-4" aria-hidden="true" />
            {wallet.isConnecting ? "Connecting..." : "Connect Wallet"}
          </button>
        )}
      </div>

      {/* Network Mismatch Banner */}
      {isWrongNetwork && (
        <div
          role="alert"
          className="border border-amber-500/40 bg-[#141417] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-xs text-[#F5F5F3] space-y-1">
            <p className="tracking-[0.16em] uppercase text-amber-400">
              Incorrect Network Detected
            </p>
            <p className="text-[#A1A1AA]">
              Switch your wallet to{" "}
              <strong className="text-[#F5F5F3]">{config.network}</strong> (Chain
              ID {config.chainId}) before sending payment.
            </p>
          </div>
          <button
            type="button"
            disabled={wallet.isSwitchingChain}
            onClick={() => void wallet.switchNetwork(config.chainId)}
            className="bg-[#F5F5F3] text-[#080808] px-4 py-2 text-[10px] tracking-[0.2em] uppercase font-medium hover:bg-white transition-colors cursor-pointer min-h-[40px] shrink-0"
          >
            {wallet.isSwitchingChain
              ? "Switching..."
              : `Switch to ${config.network}`}
          </button>
        </div>
      )}

      {/* Authoritative Payment Details */}
      <div className="border border-white/10 bg-[#080808] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#A1A1AA]">
              Network & Token
            </p>
            <p className="mt-1 text-[#F5F5F3] font-medium">
              {config.network} · {config.token}
            </p>
          </div>
          <div>
            <p className="text-[10px] tracking-[0.2em] uppercase text-[#A1A1AA]">
              Authoritative Amount Due
            </p>
            <p className="mt-1 text-[#F5F5F3] font-medium tabular-nums">
              {formattedTokenAmount
                ? `${formattedTokenAmount} ${config.token}`
                : isInitiating
                  ? "Calculating..."
                  : `Connect wallet to lock ${config.token} quote`}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-white/10">
          <p className="text-[10px] tracking-[0.2em] uppercase text-[#A1A1AA]">
            Destination Treasury Address
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-3 bg-[#141417] border border-white/10 px-3.5 py-2.5">
            <code className="text-xs text-[#F5F5F3] break-all">
              {destination || "Unavailable"}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyAddress()}
              aria-label="Copy destination address"
              className="text-[#A1A1AA] hover:text-[#F5F5F3] transition-colors cursor-pointer shrink-0 p-1"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {order.paymentExpiresAt && (
          <p className="text-[11px] text-[#A1A1AA]">
            {isReservationExpired ? (
              <>
                <span className="text-amber-400 font-medium">
                  Reservation expired at{" "}
                  <span className="tabular-nums">
                    {new Date(order.paymentExpiresAt).toLocaleTimeString()}
                  </span>
                  .
                </span>{" "}
                Required confirmations: {config.requiredConfirmations}.
              </>
            ) : (
              <>
                Reservation expires at{" "}
                <span className="text-[#F5F5F3] tabular-nums">
                  {new Date(order.paymentExpiresAt).toLocaleTimeString()}
                </span>
                {remainingSeconds !== null && (
                  <>
                    {" "}
                    (
                    <span className="text-[#F5F5F3] tabular-nums">
                      {formatCountdown(remainingSeconds)}
                    </span>{" "}
                    remaining)
                  </>
                )}
                . Required confirmations: {config.requiredConfirmations}.
              </>
            )}
          </p>
        )}

        {wallet.address && !isWrongNetwork && balances && (
          <div className="pt-3 border-t border-white/10 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[#A1A1AA]">
              <span>
                Wallet {config.token}:{" "}
                <strong className="text-[#F5F5F3] tabular-nums">
                  {balances.tokenBalance ?? "—"} {config.token}
                </strong>
              </span>
              <span>
                Gas (SepoliaETH):{" "}
                <strong className="text-[#F5F5F3] tabular-nums">
                  {Number(balances.ethBalance).toFixed(4)} ETH
                </strong>
              </span>
            </div>
            {(!balances.hasGas || !balances.hasEnoughToken) && (
              <p className="text-[11px] text-amber-400">
                {!balances.hasGas
                  ? "Insufficient SepoliaETH for gas fees. Fund your wallet from a Sepolia faucet before paying."
                  : `Insufficient ${config.token} balance for this order (${formattedTokenAmount ?? ""} ${config.token} required).`}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Pending Blockchain Confirmations (works even if wallet disconnected after refresh) */}
      {isAwaitingConfirmations && payment && (
        <div
          role="status"
          className="border border-white/15 bg-[#141417] p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-sm text-[#F5F5F3]">
              {!pollLimitReached && (
                <Loader2
                  className="w-4 h-4 text-[#C81E1E] animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              <span>
                {pollLimitReached
                  ? "Verification is taking longer than expected"
                  : "Awaiting On-Chain Verification"}
              </span>
            </div>
            <span className="text-xs text-[#A1A1AA] tabular-nums">
              {payment.confirmations} / {payment.requiredConfirmations}{" "}
              confirmations
            </span>
          </div>
          {pollLimitReached && (
            <p className="text-xs text-[#A1A1AA]">
              Your transaction has been recorded. Automatic polling paused after{" "}
              {MAX_POLL_ATTEMPTS} checks—click Refresh Verification to reconcile.
            </p>
          )}
          <p className="text-xs text-[#A1A1AA] break-all">
            Tx Hash:{" "}
            <code className="text-[#F5F5F3]">{payment.transactionHash}</code>
          </p>
          <button
            type="button"
            onClick={() => void handleManualVerifyRefresh()}
            disabled={isVerifying}
            className="inline-flex items-center gap-2 border border-white/15 px-4 py-2 text-[10px] tracking-[0.2em] uppercase text-[#F5F5F3] hover:border-white/40 cursor-pointer min-h-[40px]"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            {isVerifying ? "Checking..." : "Refresh Verification"}
          </button>
        </div>
      )}

      {/* Reservation Expired Notice */}
      {isReservationExpired && !isAwaitingConfirmations && (
        <div
          role="alert"
          className="border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-2.5 text-xs text-amber-200"
        >
          <AlertCircle
            className="w-4 h-4 text-amber-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>
            Payment reservation window has expired. Please place a new order to
            continue.
          </span>
        </div>
      )}

      {/* Error / Rejection Messages */}
      {(wallet.walletError || phaseError) && (
        <div
          role="alert"
          className="border border-white/10 border-l-2 border-l-[#C81E1E] bg-[#141417] p-4 flex items-start gap-2.5 text-xs text-[#F5F5F3]"
        >
          <AlertCircle
            className="w-4 h-4 text-[#C81E1E] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{phaseError || wallet.walletError}</span>
        </div>
      )}

      {/* Primary Transfer / Retry CTA */}
      {!isAwaitingConfirmations && (
        <button
          type="button"
          onClick={() => void handlePayNow(isTerminalRejected)}
          disabled={
            !wallet.address ||
            isWrongNetwork ||
            isReservationExpired ||
            isInitiating ||
            isTransferring ||
            isVerifying ||
            (!payment && !isTerminalRejected)
          }
          className="w-full min-h-[48px] bg-[#C81E1E] hover:bg-[#A61717] text-[#F5F5F3] px-6 text-[11px] tracking-[0.22em] uppercase font-medium transition-colors cursor-pointer disabled:bg-[#141417] disabled:text-[#71717A] disabled:border disabled:border-white/10 disabled:cursor-not-allowed"
        >
          {isReservationExpired
            ? "Reservation Expired"
            : isTransferring
              ? "Confirm Transfer in Wallet..."
              : isVerifying
                ? "Verifying Transaction..."
                : isInitiating
                  ? "Preparing Attempt..."
                  : isTerminalRejected
                    ? `Retry Payment (New Attempt) · ${formattedTokenAmount ?? ""} ${config.token}`
                    : `Pay ${formattedTokenAmount ?? ""} ${config.token}`}
        </button>
      )}
    </section>
  );
}
