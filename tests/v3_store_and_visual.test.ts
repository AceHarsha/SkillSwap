import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  STORAGE_KEY,
  loadOrInitializeState,
  persistState,
  resetDemoStore,
} from "@/lib/data/store";
import { bookSession, selectMember } from "@/lib/domain/engine";
import { selectMarketplaceOffers } from "@/lib/domain/selectors";
import { DomainError } from "@/lib/domain/types";

class MockStorage {
  map = new Map<string, string>();
  throwOnSet = false;
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.throwOnSet) throw new Error("QuotaExceededError");
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const NOW = Date.parse("2026-12-20T09:00:00.000Z");

describe("V3 Store Persistence, Marketplace UI Selectors & Visual Regression Checks (T14, T36–T45, T50–T57)", () => {
  it("T14, T37, T43, T45: persists across reload without duplicating fixtures and resets cleanly", () => {
    const storage = new MockStorage();
    const first = loadOrInitializeState(storage, NOW);
    expect(first.recoveryError).toBeNull();
    expect(first.state.offers.length).toBeGreaterThanOrEqual(12);
    expect(first.state.selectedMemberId).toBe("m1");

    // Perform a booking and member switch, then persist
    const booked = bookSession(first.state, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2",
      nowMs: NOW,
    }).state;
    const switched = selectMember(booked, "m2");
    persistState(switched, storage);

    // Reload multiple times (T14, T37)
    const reload1 = loadOrInitializeState(storage, NOW + 5000);
    const reload2 = loadOrInitializeState(storage, NOW + 10000);
    expect(reload1.state).toEqual(switched);
    expect(reload2.state).toEqual(switched);
    expect(reload2.state.selectedMemberId).toBe("m2");

    // Reset demo restores fresh seed & default m1 (T45)
    const reset = resetDemoStore(storage, NOW + 20000);
    expect(reset.selectedMemberId).toBe("m1");
    expect(reset.bookings.some((b) => b.learnerId === "m1")).toBe(false);
  });

  it("T36: storage write failure throws STORAGE_ERROR and corrupt data creates backup without fake success", () => {
    const storage = new MockStorage();
    const { state } = loadOrInitializeState(storage, NOW);
    const candidate = bookSession(state, {
      learnerId: "m1",
      offerId: "o01",
      slotId: "o01-s2",
      nowMs: NOW,
    }).state;

    storage.throwOnSet = true;
    expect(() => persistState(candidate, storage)).toThrowError(DomainError);

    // Corrupt storage triggers backup key + recoveryError
    storage.throwOnSet = false;
    storage.setItem(STORAGE_KEY, "{broken-json");
    const recovered = loadOrInitializeState(storage, NOW);
    expect(recovered.wasCorruptOrIncompatible).toBe(true);
    expect(recovered.recoveryError).toBeTruthy();
    expect(
      Array.from(storage.map.keys()).some((k) =>
        k.startsWith("skillswap:backup:corrupt:"),
      ),
    ).toBe(true);
  });

  it("T40 & T41: marketplace shows 12+ offers, dynamic Fully Booked, combined filters & deterministic sorting", () => {
    const storage = new MockStorage();
    const { state } = loadOrInitializeState(storage, NOW);

    const all = selectMarketplaceOffers(state, {
      selectedMemberId: "m1",
      nowMs: NOW,
    });
    expect(all.length).toBeGreaterThanOrEqual(12);

    // Photography (o11) must be dynamically Fully Booked
    const photo = all.find((x) => x.offer.id === "o11");
    expect(photo?.isFullyBooked).toBe(true);
    expect(photo?.openSlotCount).toBe(0);

    // Own offer (o06) flagged as isOwnOffer
    const pubSpeak = all.find((x) => x.offer.id === "o06");
    expect(pubSpeak?.isOwnOffer).toBe(true);

    // Combined search + category + level
    const progBeginner = selectMarketplaceOffers(state, {
      search: "  kabir ",
      category: "Programming",
      level: "Beginner",
      sortBy: "cost-asc",
      selectedMemberId: "m1",
      nowMs: NOW,
    });
    expect(progBeginner).toHaveLength(1);
    expect(progBeginner[0].offer.title).toBe("Python Basics");

    // Rating sort places unrated offers last
    const byRatingHigh = selectMarketplaceOffers(state, {
      sortBy: "rating-high",
      selectedMemberId: "m1",
      nowMs: NOW,
    });
    expect(byRatingHigh[0].averageRating).toBe(5);
    expect(byRatingHigh[byRatingHigh.length - 1].averageRating).toBeNull();
  });

  it("T50–T57: Soft Glass 3D CSS tokens, accessibility, reduced-motion, fallback & identity checks", () => {
    const root = path.resolve(import.meta.dirname, "..");
    const globalsCss = fs.readFileSync(path.join(root, "app/globals.css"), "utf8");
    const landingTsx = fs.readFileSync(path.join(root, "app/page.tsx"), "utf8");
    const orbitTsx = fs.readFileSync(
      path.join(root, "components/SkillExchangeOrbit.tsx"),
      "utf8",
    );

    // Exact 5 palette hexes and V3 Soft Glass 3D tokens
    expect(globalsCss).toContain("#247BA0");
    expect(globalsCss).toContain("#70C1B3");
    expect(globalsCss).toContain("#B2DBBF");
    expect(globalsCss).toContain("#F3FFBD");
    expect(globalsCss).toContain("#FF1654");
    expect(globalsCss).toContain("--neo-base: #E8F2EF");
    expect(globalsCss).toContain("--depth-perspective: 900px");

    // T52 & T53: reduced motion & unsupported backdrop-filter fallback
    expect(globalsCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(globalsCss).toContain("@supports not (backdrop-filter: blur(16px))");
    expect(globalsCss).toContain("@media (hover: hover) and (pointer: fine)");

    // T50: Exact identity text in landing & policy
    const policyTs = fs.readFileSync(
      path.join(root, "lib/domain/policy.ts"),
      "utf8",
    );
    expect(policyTs).toContain("Harsh Vardhan");
    expect(policyTs).toContain("2601030051");
    expect(landingTsx).toContain("PARTICIPANT.NAME");
    expect(landingTsx).toContain("PARTICIPANT.ROLL_NUMBER");

    // T57: SkillExchangeOrbit is decorative (aria-hidden) with no heavy 3D packages
    expect(orbitTsx).toContain('aria-hidden="true"');
    const pkg = fs.readFileSync(path.join(root, "package.json"), "utf8");
    expect(pkg).not.toContain("three");
    expect(pkg).not.toContain("@react-three");
  });
});
