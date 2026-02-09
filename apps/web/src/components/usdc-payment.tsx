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
  ESCROW_ADDRESS,
  USDC_DECIMALS,
  erc20Abi,
  escrowAbi,
} from "@/lib/contracts";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

type Step = "connect" | "approve" | "deposit" | "confirming" | "done" | "error";

interface UsdcPaymentProps {
  fixId: string;
  /** Dollar amount to pay (e.g. 1.50) */
  amount: number;
  onSuccess?: (txHash: string) => void;
}

function fixIdToBytes32(fixId: string): Hex {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(fixId).slice(0, 32);
  return pad(toHex(bytes), { size: 32 });
}

export function UsdcPayment({ fixId, amount, onSuccess }: UsdcPaymentProps) {
  const { address, isConnected } = useAccount();
  const [step, setStep] = useState<Step>(isConnected ? "approve" : "connect");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const amountInUnits = parseUnits(amount.toFixed(USDC_DECIMALS), USDC_DECIMALS);
  const fixIdBytes = fixIdToBytes32(fixId);

  // Read current allowance
  const { data: allowance } = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, ESCROW_ADDRESS] : undefined,
    query: { enabled: !!address },
  });

  // Read USDC balance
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

  // Write hooks
  const {
    writeContract: approve,
    data: approveTxHash,
    isPending: isApproving,
  } = useWriteContract();

  const {
    writeContract: deposit,
    data: depositTxHash,
    isPending: isDepositing,
  } = useWriteContract();

  // Wait for approve tx
  const { isLoading: isWaitingApprove, isSuccess: approveConfirmed } =
    useWaitForTransactionReceipt({
      hash: approveTxHash,
    });

  // Wait for deposit tx
  const { isLoading: isWaitingDeposit, isSuccess: depositConfirmed } =
    useWaitForTransactionReceipt({
      hash: depositTxHash,
    });

  // Derive resolved step from confirmation status (avoids setState in effects)
  const resolvedStep = useMemo((): Step => {
    if (step === "confirming" && depositConfirmed) return "done";
    if (step === "approve" && approveConfirmed) return "deposit";
    return step;
  }, [step, approveConfirmed, depositConfirmed]);

  // Notify parent when deposit confirms (calls prop callback, not setState)
  useEffect(() => {
    if (depositConfirmed && depositTxHash) {
      onSuccess?.(depositTxHash);
    }
  }, [depositConfirmed, depositTxHash, onSuccess]);

  function handleApprove() {
    setErrorMsg(null);
    if (hasAllowance) {
      setStep("deposit");
      return;
    }
    approve(
      {
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [ESCROW_ADDRESS, amountInUnits],
      },
      {
        onError(err) {
          setErrorMsg(err.message);
          setStep("error");
        },
      },
    );
  }

  function handleDeposit() {
    setErrorMsg(null);
    setStep("confirming");
    deposit(
      {
        address: ESCROW_ADDRESS,
        abi: escrowAbi,
        functionName: "deposit",
        args: [fixIdBytes, amountInUnits],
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
          Connect your wallet to pay with USDC on Base.
        </p>
        <ConnectWallet />
      </div>
    );
  }

  if (resolvedStep === "done") {
    return (
      <div className="flex items-center gap-2 text-sm text-green-400">
        <CheckCircle2 className="h-4 w-4" />
        USDC payment confirmed!
        {depositTxHash && (
          <a
            href={`https://basescan.org/tx/${depositTxHash}`}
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

  const insufficientBalance = address && !hasSufficientBalance && balance !== undefined;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm">
        <ConnectWallet />
      </div>

      {insufficientBalance && (
        <p className="text-sm text-destructive">
          Insufficient USDC balance. You need{" "}
          {amount.toFixed(2)} USDC.
        </p>
      )}

      {(resolvedStep === "approve" || resolvedStep === "deposit") && (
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
          {(hasAllowance || resolvedStep === "deposit") && (
            <Button
              size="sm"
              disabled={isDepositing || isWaitingDeposit || !!insufficientBalance}
              onClick={handleDeposit}
            >
              {isDepositing || isWaitingDeposit ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {hasAllowance ? "Pay" : "2. Pay"} ${amount.toFixed(2)} USDC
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
