import { assertInvariants } from "@/lib/domain/engine";
import { DomainError, type SkillSwapState } from "@/lib/domain/types";
import { buildSeedState } from "./seed";

export const STORAGE_KEY = "skillswap:v2";
const LEGACY_V1_KEY = "skillswap_demo_snapshot_v1";
const BACKUP_PREFIX = "skillswap:backup:";

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function isValidStateShape(candidate: unknown): candidate is SkillSwapState {
  if (!candidate || typeof candidate !== "object") return false;
  const s = candidate as Partial<SkillSwapState>;
  if (s.schemaVersion !== 2) return false;
  if (typeof s.selectedMemberId !== "string") return false;
  if (
    !Array.isArray(s.members) ||
    !Array.isArray(s.offers) ||
    !Array.isArray(s.slots) ||
    !Array.isArray(s.bookings) ||
    !Array.isArray(s.ledger) ||
    !Array.isArray(s.reviews) ||
    !Array.isArray(s.cancellationReserve)
  ) {
    return false;
  }
  const allObjects = [
    ...s.members,
    ...s.offers,
    ...s.slots,
    ...s.bookings,
    ...s.ledger,
    ...s.reviews,
    ...s.cancellationReserve,
  ].every((item) => item !== null && typeof item === "object");
  if (!allObjects) return false;
  if (!s.members.some((m) => m.id === s.selectedMemberId)) return false;
  return true;
}

export interface LoadStoreResult {
  state: SkillSwapState;
  recoveryError: string | null;
  wasCorruptOrIncompatible: boolean;
}

export function loadOrInitializeState(
  storage: StorageLike | null = getBrowserStorage(),
  nowMs: number = Date.now(),
): LoadStoreResult {
  if (!storage) {
    return {
      state: buildSeedState(nowMs),
      recoveryError: null,
      wasCorruptOrIncompatible: false,
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return {
      state: buildSeedState(nowMs),
      recoveryError:
        "Browser local storage is unavailable. Changes may not persist across refreshes.",
      wasCorruptOrIncompatible: false,
    };
  }

  if (!raw) {
    // Check if an older v1 snapshot exists; preserve backup without silently converting financial history
    try {
      const legacyRaw = storage.getItem(LEGACY_V1_KEY);
      if (legacyRaw) {
        storage.setItem(`${BACKUP_PREFIX}v1:${Date.now()}`, legacyRaw);
      }
    } catch {
      // ignore backup write errors
    }

    const seeded = buildSeedState(nowMs);
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    } catch {
      return {
        state: seeded,
        recoveryError:
          "Could not save initial demo data to browser storage. Check storage permissions.",
        wasCorruptOrIncompatible: false,
      };
    }
    return {
      state: seeded,
      recoveryError: null,
      wasCorruptOrIncompatible: false,
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidStateShape(parsed)) {
      throw new Error("Incompatible SkillSwap state shape");
    }
    assertInvariants(parsed);
    return {
      state: parsed,
      recoveryError: null,
      wasCorruptOrIncompatible: false,
    };
  } catch {
    try {
      storage.setItem(`${BACKUP_PREFIX}corrupt:${Date.now()}`, raw);
    } catch {
      // ignore quota error during backup
    }
    return {
      state: buildSeedState(nowMs),
      recoveryError:
        "Saved browser data was corrupted or incompatible. Raw data was backed up; use Reset Demo if you want to reinitialize storage.",
      wasCorruptOrIncompatible: true,
    };
  }
}

export function persistState(
  nextState: SkillSwapState,
  storage: StorageLike | null = getBrowserStorage(),
): void {
  assertInvariants(nextState);
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    throw new DomainError("STORAGE_ERROR");
  }
}

export function resetDemoStore(
  storage: StorageLike | null = getBrowserStorage(),
  nowMs: number = Date.now(),
): SkillSwapState {
  const fresh = buildSeedState(nowMs);
  if (storage) {
    try {
      storage.removeItem(STORAGE_KEY);
      storage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      throw new DomainError("STORAGE_ERROR");
    }
  }
  return fresh;
}
