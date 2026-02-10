"use client";

import { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { parseUnits, type Hex, pad, toHex } from "viem";
import { Button } from "@/components/ui/button";
import { ConnectWallet } from "@/components/connect-wallet";
import {
  USDC_ADDRESS,
  SUBSCRIPTION_ADDRESS,
  USDC_DECIMALS,
  erc20Abi,
  subscriptionAbi,
} from "@/lib/contracts";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

type Step = "connect" | "approve" | "subscribe" | "confirming" | "done" | "error";

interface UsdcSubscriptionProps {
  userId: string;
  /** Monthly price in USD (e.g. 19 for Pro) */
  monthlyPrice: number;
  months: number;
  onSuccess?: (txHash: string) => void;
}

function userIdToBytes32(userId: string): Hex {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(userId).slice(0, 32);
  return pad(toHex(bytes), { size: 32 });
}

export function UsdcSubscription({
  userId,
  monthlyPrice,
  months,
  onSuccess,
}: UsdcSubscriptionProps) {
  const { address, isConnected } = useAccount();
  const [step, setStep] = useState<Step>(isConnected ? "approve" : "connect");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalAmount = monthlyPrice * months;
  const amountInUnits = parseUnits(
    totalAmount.toFixed(USDC_DECIMALS),
    USDC_DECIMALS,
  );
  const userIdBytes = userIdToBytes32(userId);

  const { data: allowance } = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, SUBSCRIPTION_ADDRESS] : undefined,
    query: { enabled: !!address },
  });

  const { data: balance } = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const hasAllowance =
    allowance !== undefined && allowance >= amountInUnits;

  const hasSufficientBalance =
    balance !== undefined && balance >= amountInUnits;

  const {
    writeContract: approve,
    data: approveTxHash,
    isPending: isApproving,
  } = useWriteContract();

  const {
    writeContract: subscribe,
    data: subscribeTxHash,
    isPending: isSubscribing,
  } = useWriteContract();

  const { isLoading: isWaitingApprove, isSuccess: approveConfirmed } =
    useWaitForTransactionReceipt({ hash: approveTxHash });

  const { isLoading: isWaitingSubscribe, isSuccess: subscribeConfirmed } =
    useWaitForTransactionReceipt({ hash: subscribeTxHash });

  const resolvedStep = useMemo((): Step => {
    if (step === "confirming" && subscribeConfirmed) return "done";
    if (step === "approve" && approveConfirmed) return "subscribe";
    return step;
  }, [step, approveConfirmed, subscribeConfirmed]);

  useEffect(() => {
    if (subscribeConfirmed && subscribeTxHash) {
      onSuccess?.(subscribeTxHash);
    }
  }, [subscribeConfirmed, subscribeTxHash, onSuccess]);

  function handleApprove() {
    setErrorMsg(null);
    if (hasAllowance) {
      setStep("subscribe");
      return;
    }
    approve(
      {
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [SUBSCRIPTION_ADDRESS, amountInUnits],
      },
      {
        onError(err) {
          setErrorMsg(err.message);
          setStep("error");
        },
      },
    );
  }

  function handleSubscribe() {
    setErrorMsg(null);
    setStep("confirming");
    subscribe(
      {
        address: SUBSCRIPTION_ADDRESS,
        abi: subscriptionAbi,
        functionName: "subscribe",
        args: [userIdBytes, amountInUnits, BigInt(months)],
      },
      {
        onError(err) {
          setErrorMsg(err.message);
          setStep("error");
        },
      },
    );
  }

  if (!isConnected) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Connect your wallet to subscribe with USDC on Base.
        </p>
        <ConnectWallet />
      </div>
    );
  }

  if (resolvedStep === "done") {
    return (
      <div className="flex items-center gap-2 text-sm text-green-400">
        <CheckCircle2 className="h-4 w-4" />
        USDC subscription confirmed!
        {subscribeTxHash && (
          <a
            href={`https://basescan.org/tx/${subscribeTxHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            View tx
          </a>
        )}
      </div>
    );
  }

  if (resolvedStep === "error") {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" />
          {errorMsg ?? "Transaction failed"}
        </div>
        <Button variant="outline" size="sm" onClick={() => setStep("approve")}>
          Try again
        </Button>
      </div>
    );
  }

  const insufficientBalance =
    address && !hasSufficientBalance && balance !== undefined;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <ConnectWallet />
      </div>

      <div className="text-sm text-muted-foreground">
        {months} month{months > 1 ? "s" : ""} at ${monthlyPrice}/mo ={" "}
        <span className="font-mono font-medium">${totalAmount} USDC</span>
      </div>

      {insufficientBalance && (
        <p className="text-sm text-destructive">
          Insufficient USDC balance. You need ${totalAmount} USDC.
        </p>
      )}

      {(resolvedStep === "approve" || resolvedStep === "subscribe") && (
        <div className="flex gap-2">
          {!hasAllowance && resolvedStep === "approve" && (
            <Button
              size="sm"
              disabled={isApproving || isWaitingApprove || !!insufficientBalance}
              onClick={handleApprove}
            >
              {isApproving || isWaitingApprove ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              1. Approve USDC
            </Button>
          )}
          {(hasAllowance || resolvedStep === "subscribe") && (
            <Button
              size="sm"
              disabled={
                isSubscribing || isWaitingSubscribe || !!insufficientBalance
              }
              onClick={handleSubscribe}
            >
              {isSubscribing || isWaitingSubscribe ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {hasAllowance ? "Subscribe" : "2. Subscribe"} ${totalAmount} USDC
            </Button>
          )}
        </div>
      )}

      {resolvedStep === "confirming" && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Waiting for confirmation...
        </div>
      )}
    </div>
  );
}
