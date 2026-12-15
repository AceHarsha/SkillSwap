"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  bookSession,
  cancelSession,
  completeSession,
  createOfferWithSlots,
  rateSession,
  selectMember,
} from "@/lib/domain/engine";
import {
  getActiveLearnerBookingCount,
  getMemberBalance,
  getMemberById,
} from "@/lib/domain/selectors";
import {
  DomainError,
  type Booking,
  type Member,
  type Offer,
  type Review,
  type SkillSwapState,
  type Slot,
} from "@/lib/domain/types";
import {
  STORAGE_KEY,
  loadOrInitializeState,
  persistState,
  resetDemoStore,
} from "@/lib/data/store";

export interface ToastMessage {
  id: string;
  tone: "success" | "error" | "info";
  title: string;
  detail?: string;
}

export interface WalletPulse {
  delta: number;
  key: number;
}

interface SkillSwapContextValue {
  hydrated: boolean;
  state: SkillSwapState | null;
  nowMs: number;
  selectedMember: Member | null;
  selectedBalance: number;
  activeLearnerCount: number;
  recoveryError: string | null;
  walletPulse: WalletPulse | null;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
  switchMember: (memberId: string) => void;
  resetDemo: () => void;
  bookSlotAction: (input: { offerId: string; slotId: string }) => Booking;
  cancelBookingAction: (bookingId: string) => {
    booking: Booking;
    refundAmount: number;
    withheldAmount: number;
    isFullRefund: boolean;
  };
  completeBookingAction: (bookingId: string) => {
    booking: Booking;
    earnedAmount: number;
  };
  rateBookingAction: (input: { bookingId: string; rating: number }) => Review;
  createOfferAction: (input: {
    title: string;
    category: string;
    level: string;
    durationMinutes: number;
    cost: number;
    description?: string;
    slotStartsMs: number[];
  }) => { offer: Offer; slots: Slot[] };
}

const SkillSwapContext = createContext<SkillSwapContextValue | undefined>(undefined);

export function SkillSwapProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<SkillSwapState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [walletPulse, setWalletPulse] = useState<WalletPulse | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
      setTimeout(() => {
        dismissToast(id);
      }, 4500);
    },
    [dismissToast],
  );

  const triggerWalletPulse = useCallback((delta: number) => {
    if (delta === 0) return;
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    setWalletPulse({ delta, key: Date.now() });
    pulseTimerRef.current = setTimeout(() => {
      setWalletPulse(null);
    }, 1800);
  }, []);

  const reloadFromStorage = useCallback(() => {
    const loaded = loadOrInitializeState(
      typeof window !== "undefined" ? window.localStorage : null,
      Date.now(),
    );
    setState(loaded.state);
    setRecoveryError(loaded.recoveryError);
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      reloadFromStorage();
      setHydrated(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [reloadFromStorage]);

  // Periodically refresh real clock and sync across browser tabs
  useEffect(() => {
    if (!hydrated) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);

    function onFocus() {
      setNowMs(Date.now());
    }

    function onStorage(e: StorageEvent) {
      if (e.key === STORAGE_KEY || e.key === null) {
        reloadFromStorage();
      }
    }

    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
    };
  }, [hydrated, reloadFromStorage]);

  const commitTransition = useCallback(
    <T,>(
      runner: (
        latest: SkillSwapState,
        currentNow: number,
      ) => { nextState: SkillSwapState; output: T },
      pulseOnBalanceChange = true,
    ): T => {
      const currentNow = Date.now();
      const loaded = loadOrInitializeState(
        typeof window !== "undefined" ? window.localStorage : null,
        currentNow,
      );
      const latest = loaded.state;
      const beforeBal = getMemberBalance(latest, latest.selectedMemberId);

      const { nextState, output } = runner(latest, currentNow);
      // Persist atomically before updating UI state (throws STORAGE_ERROR on failure)
      persistState(
        nextState,
        typeof window !== "undefined" ? window.localStorage : null,
      );

      const afterBal = getMemberBalance(nextState, nextState.selectedMemberId);
      setState(nextState);
      setNowMs(currentNow);
      setRecoveryError(null);

      if (pulseOnBalanceChange && afterBal !== beforeBal) {
        triggerWalletPulse(afterBal - beforeBal);
      }

      return output;
    },
    [triggerWalletPulse],
  );

  const switchMember = useCallback(
    (memberId: string) => {
      try {
        commitTransition((latest) => {
          const nextState = selectMember(latest, memberId);
          return { nextState, output: undefined };
        }, false);
      } catch (err) {
        pushToast({
          tone: "error",
          title: err instanceof Error ? err.message : "Could not switch member.",
        });
      }
    },
    [commitTransition, pushToast],
  );

  const resetDemo = useCallback(() => {
    try {
      const currentNow = Date.now();
      const fresh = resetDemoStore(
        typeof window !== "undefined" ? window.localStorage : null,
        currentNow,
      );
      setState(fresh);
      setNowMs(currentNow);
      setRecoveryError(null);
      setWalletPulse(null);
      pushToast({
        tone: "info",
        title: "Demo data reset",
        detail: "Restored 6 demo members, 12+ offers, and fresh 7-day slots.",
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: err instanceof DomainError ? err.message : "Failed to reset demo.",
      });
    }
  }, [pushToast]);

  const bookSlotAction = useCallback(
    (input: { offerId: string; slotId: string }) => {
      return commitTransition((latest, currentNow) => {
        const res = bookSession(latest, {
          learnerId: latest.selectedMemberId,
          offerId: input.offerId,
          slotId: input.slotId,
          nowMs: currentNow,
        });
        return { nextState: res.state, output: res.booking };
      });
    },
    [commitTransition],
  );

  const cancelBookingAction = useCallback(
    (bookingId: string) => {
      return commitTransition((latest, currentNow) => {
        const res = cancelSession(latest, {
          actorId: latest.selectedMemberId,
          bookingId,
          nowMs: currentNow,
        });
        return {
          nextState: res.state,
          output: {
            booking: res.booking,
            refundAmount: res.refundAmount,
            withheldAmount: res.withheldAmount,
            isFullRefund: res.isFullRefund,
          },
        };
      });
    },
    [commitTransition],
  );

  const completeBookingAction = useCallback(
    (bookingId: string) => {
      return commitTransition((latest, currentNow) => {
        const res = completeSession(latest, {
          actorId: latest.selectedMemberId,
          bookingId,
          nowMs: currentNow,
        });
        return {
          nextState: res.state,
          output: {
            booking: res.booking,
            earnedAmount: res.earnedAmount,
          },
        };
      });
    },
    [commitTransition],
  );

  const rateBookingAction = useCallback(
    (input: { bookingId: string; rating: number }) => {
      return commitTransition((latest, currentNow) => {
        const res = rateSession(latest, {
          actorId: latest.selectedMemberId,
          bookingId: input.bookingId,
          rating: input.rating,
          nowMs: currentNow,
        });
        return { nextState: res.state, output: res.review };
      }, false);
    },
    [commitTransition],
  );

  const createOfferAction = useCallback(
    (input: {
      title: string;
      category: string;
      level: string;
      durationMinutes: number;
      cost: number;
      description?: string;
      slotStartsMs: number[];
    }) => {
      return commitTransition((latest, currentNow) => {
        const res = createOfferWithSlots(latest, {
          mentorId: latest.selectedMemberId,
          ...input,
          nowMs: currentNow,
        });
        return {
          nextState: res.state,
          output: { offer: res.offer, slots: res.slots },
        };
      }, false);
    },
    [commitTransition],
  );

  const selectedMember = useMemo(() => {
    if (!state) return null;
    return getMemberById(state, state.selectedMemberId) ?? null;
  }, [state]);

  const selectedBalance = useMemo(() => {
    if (!state) return 10;
    return getMemberBalance(state, state.selectedMemberId);
  }, [state]);

  const activeLearnerCount = useMemo(() => {
    if (!state) return 0;
    return getActiveLearnerBookingCount(state, state.selectedMemberId);
  }, [state]);

  const value = useMemo<SkillSwapContextValue>(
    () => ({
      hydrated,
      state,
      nowMs,
      selectedMember,
      selectedBalance,
      activeLearnerCount,
      recoveryError,
      walletPulse,
      toasts,
      pushToast,
      dismissToast,
      switchMember,
      resetDemo,
      bookSlotAction,
      cancelBookingAction,
      completeBookingAction,
      rateBookingAction,
      createOfferAction,
    }),
    [
      hydrated,
      state,
      nowMs,
      selectedMember,
      selectedBalance,
      activeLearnerCount,
      recoveryError,
      walletPulse,
      toasts,
      pushToast,
      dismissToast,
      switchMember,
      resetDemo,
      bookSlotAction,
      cancelBookingAction,
      completeBookingAction,
      rateBookingAction,
      createOfferAction,
    ],
  );

  return (
    <SkillSwapContext.Provider value={value}>{children}</SkillSwapContext.Provider>
  );
}

export function useSkillSwap() {
  const ctx = useContext(SkillSwapContext);
  if (!ctx) {
    throw new Error("useSkillSwap must be used within SkillSwapProvider");
  }
  return ctx;
}
