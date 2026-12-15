import { test, expect, chromium, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function attachConsoleGuards(page: Page, errors: string[]) {
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
}

async function selectMember(page: Page, memberId: string) {
  await page.locator("#demo-member-select").selectOption(memberId);
}

test.describe("SkillSwap V8 Interactive, Security, Accessibility & Performance Audit", () => {
  test("P01, T46, T50–T56: landing identity, responsiveness (320..1920), security headers, reduced motion & keyboard skip/dialog", async ({
    page,
  }) => {
    const errors: string[] = [];
    attachConsoleGuards(page, errors);

    const viewports = [
      { width: 320, height: 700 },
      { width: 360, height: 740 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const response = await page.goto("/");
      expect(response?.status()).toBe(200);

      if (vp.width === 1440) {
        const headers = response?.headers() ?? {};
        expect(headers["x-content-type-options"]).toBe("nosniff");
        expect(headers["x-frame-options"]).toBe("DENY");
        expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
        expect(headers["content-security-policy"]).toContain("default-src 'self'");
      }

      const nameLoc = page.getByRole("main").getByText("Developed by Harsh Vardhan");
      const rollLoc = page.getByRole("main").getByText("Roll Number: 2601030051");
      await expect(nameLoc).toBeVisible();
      await expect(rollLoc).toBeVisible();

      const rollBox = await rollLoc.boundingBox();
      expect(rollBox).not.toBeNull();
      expect(rollBox!.y + rollBox!.height).toBeLessThan(vp.height);

      await expect(page.getByRole("link", { name: "Explore Skills" })).toBeVisible();

      // V5 Brand Logo & Favicon integrity check (scroll footer into view first so lazy footer logo loads)
      await page.locator("footer").scrollIntoViewIfNeeded();
      const logoCheck = await page.evaluate(async () => {
        const imgs = Array.from(document.querySelectorAll("img"));
        const symbolImgs = imgs.filter((img) =>
          img.getAttribute("src")?.includes("skillswap-symbol.webp"),
        );
        await Promise.all(
          symbolImgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((resolve) => {
                  img.addEventListener("load", () => resolve(), { once: true });
                  img.addEventListener("error", () => resolve(), { once: true });
                }),
          ),
        );
        const loaded = symbolImgs.every(
          (img) =>
            img.complete &&
            img.naturalWidth > 0 &&
            Math.abs(img.naturalWidth - img.naturalHeight) <= 4,
        );
        const favicon = document.querySelector('link[rel*="icon"]');
        return {
          count: symbolImgs.length,
          loaded,
          faviconHref: favicon?.getAttribute("href") ?? "",
        };
      });
      expect(logoCheck.count).toBeGreaterThanOrEqual(2);
      expect(logoCheck.loaded).toBe(true);
      expect(logoCheck.faviconHref).toContain("favicon.ico");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }

    await expect(
      page.locator("footer").getByText("Exchange Knowledge · Learn Together"),
    ).toBeVisible();

    await expect(page.getByText(/Backend Configuration Required/i)).toHaveCount(0);
    await expect(page.getByText(/Roll Number Unset/i)).toHaveCount(0);

    // Skip-to-content keyboard link + modal focus restoration
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();

    const resetBtn = page.getByRole("button", { name: "Reset demo data" });
    await resetBtn.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(resetBtn).toBeFocused();

    // Reduced motion check
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/marketplace");
    await expect(page.getByRole("heading", { name: "Skill Marketplace" })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("WCAG 2.2 AA Axe-Core automated accessibility scan across all routes + synthetic performance metrics", async ({
    page,
  }) => {
    const errors: string[] = [];
    attachConsoleGuards(page, errors);

    const routes = ["/", "/marketplace", "/book/o01", "/wallet", "/sessions", "/mentor"];
    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();

      const seriousOrCritical = results.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious",
      );
      expect(
        seriousOrCritical,
        `Axe critical/serious violations on ${route}: ${JSON.stringify(seriousOrCritical, null, 2)}`,
      ).toEqual([]);
    }

    // Measure real synthetic Chromium performance & Web Vitals (FCP, LCP, CLS) on landing page
    await page.addInitScript(() => {
      const w = window as unknown as {
        __perfMetrics?: { lcpMs: number; cls: number };
      };
      w.__perfMetrics = { lcpMs: 0, cls: 0 };
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          w.__perfMetrics!.lcpMs = Math.max(w.__perfMetrics!.lcpMs, entry.startTime);
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
          if (!entry.hadRecentInput) {
            w.__perfMetrics!.cls += entry.value ?? 0;
          }
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const perf = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const paint = performance.getEntriesByType("paint");
      const fcp = paint.find((p) => p.name === "first-contentful-paint")?.startTime ?? null;
      const w = window as unknown as {
        __perfMetrics?: { lcpMs: number; cls: number };
      };
      return {
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadMs: nav ? Math.round(nav.loadEventEnd) : null,
        fcpMs: fcp ? Math.round(fcp) : null,
        lcpMs: Math.round(w.__perfMetrics?.lcpMs ?? 0),
        cls: Number((w.__perfMetrics?.cls ?? 0).toFixed(4)),
        transferSizeBytes: nav ? nav.transferSize : null,
      };
    });
    console.log("SYNTHETIC_PERF_LANDING:", JSON.stringify(perf));
    expect(perf.loadMs ?? 0).toBeLessThan(2500);
    expect(perf.lcpMs).toBeLessThanOrEqual(2500);
    expect(perf.cls).toBeLessThanOrEqual(0.1);

    expect(errors).toEqual([]);
  });

  test("T40–T42: marketplace 12+ offers, combined search/filter/sort, Fully Booked, Your offer & empty state", async ({
    page,
  }) => {
    const errors: string[] = [];
    attachConsoleGuards(page, errors);

    await page.goto("/marketplace");
    await expect(page.getByText(/Showing 12 of 12 offers/)).toBeVisible();

    await expect(page.getByRole("button", { name: "Fully Booked" })).toBeDisabled();
    await expect(page.getByText("Your offer").first()).toBeVisible();

    await page.getByLabel("Search skill offers").fill("  kabir  ");
    await page.getByRole("tab", { name: "Programming" }).click();
    await page.getByLabel("Filter by level").selectOption("Beginner");
    await expect(page.getByText("Showing 1 of 12 offers")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Python Basics" })).toBeVisible();

    await page.getByLabel("Search skill offers").fill("nonexistent-xyz");
    await expect(page.getByText("No matching skill offers")).toBeVisible();
    await page.getByRole("button", { name: "Clear all filters" }).click();
    await expect(page.getByText("Showing 12 of 12 offers")).toBeVisible();

    await page.getByLabel("Sort offers").selectOption("rating-high");
    const firstTitle = await page.locator("article h2").first().textContent();
    expect(firstTitle).toBe("Figma UI Design");

    expect(errors).toEqual([]);
  });

  test("P02–P08, P10–P12, B01–B06 & XSS Safety: full E2E workflows, rejections, early/late cancel, completion, rating, XSS offer & reset", async ({
    page,
  }) => {
    const errors: string[] = [];
    attachConsoleGuards(page, errors);

    await page.goto("/marketplace");
    await expect(page.locator("#demo-member-select")).toHaveValue("m1");

    // P02: Book cost 3 (+5h slot on o01 Python Basics) as Aanya Demo (10 cr -> 7 cr)
    await page.goto("/book/o01");
    await expect(page.getByText("Current Balance")).toBeVisible();
    const slotButtons = page.locator("section button", { hasText: "3 cr" });
    await expect(slotButtons).toHaveCount(3);
    await slotButtons.nth(1).click();

    await page.getByRole("button", { name: "Review & Confirm Booking" }).click();
    await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();

    await expect(page.getByText("Session Booked Successfully!")).toBeVisible();
    const bookingIdText = await page.locator("strong.select-all").textContent();
    expect(bookingIdText).toMatch(/^SS-/);

    // Check Wallet & Ledger
    await page.goto("/wallet");
    await expect(page.getByText("7 credits")).toBeVisible();
    await expect(page.getByText("Reconciled: 10 + (-3) = 7 cr")).toBeVisible();
    await expect(page.getByText(bookingIdText!).first()).toBeVisible();

    // P03: Member switch to Kabir (m2) and back to Aanya (m1)
    await selectMember(page, "m2");
    await expect(page.getByText("Acting as: Kabir Demo")).toBeVisible();
    await selectMember(page, "m1");
    await expect(page.getByText("7 credits")).toBeVisible();

    // P10: Refresh 5 consecutive times
    for (let i = 0; i < 5; i++) {
      await page.reload();
    }
    await expect(page.getByText("7 credits")).toBeVisible();
    await expect(page.getByText(bookingIdText!).first()).toBeVisible();

    // B05: Overlapping booking
    await page.goto("/book/o02");
    await page.getByRole("button", { name: "Review & Confirm Booking" }).click();
    await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();
    await expect(
      page
        .getByRole("main")
        .getByText("This session overlaps another booking. Choose a different time."),
    ).toBeVisible();

    // B06: Own offer (/book/o06)
    await page.goto("/book/o06");
    await expect(page.getByText(/you cannot book your own offer/i)).toBeVisible();
    await page.getByRole("button", { name: "Review & Confirm Booking" }).click();
    await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();
    await expect(
      page
        .getByRole("main")
        .getByText("You cannot book your own offer.", { exact: true }),
    ).toBeVisible();

    // B02: Fully Booked (/book/o11)
    await page.goto("/book/o11");
    await expect(page.getByText(/Fully Booked — no open future slots/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "No Open Slots" })).toBeDisabled();

    // B01: Insufficient credits
    await selectMember(page, "m4");
    await page.goto("/book/o08");
    await page.getByRole("button", { name: "Review & Confirm Booking" }).click();
    await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();
    await expect(
      page
        .getByRole("main")
        .getByText("Not enough credits. Choose a lower-cost session."),
    ).toBeVisible();

    // P04: Early cancel -> full +3 cr refund
    await selectMember(page, "m1");
    await page.goto("/sessions");
    await page.getByRole("button", { name: "Cancel Session" }).click();
    await expect(page.getByText("100% Early")).toBeVisible();
    await page.getByRole("button", { name: "Confirm Cancel" }).click();
    await expect(page.getByText("Refunded: 3 cr")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Refunded: 3 cr")).toBeVisible();
    await page.goto("/wallet");
    await expect(page.getByText("10 credits", { exact: true })).toBeVisible();

    // P05: Late cancel (< 2h)
    await page.goto("/book/o01");
    await page.locator("section button", { hasText: "3 cr" }).first().click();
    await page.getByRole("button", { name: "Review & Confirm Booking" }).click();
    await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();
    await expect(page.getByText("Session Booked Successfully!")).toBeVisible();

    await page.goto("/sessions");
    await page
      .locator("article", { hasText: "Booked" })
      .getByRole("button", { name: "Cancel Session" })
      .click();
    await expect(page.getByText("50% Floored Late")).toBeVisible();
    await page.getByRole("button", { name: "Confirm Cancel" }).click();
    await expect(
      page.getByText(/Refunded: 1 cr · 2 cr withheld in system cancellation reserve/),
    ).toBeVisible();
    await page.reload();
    await page.goto("/wallet");
    await expect(page.getByText("8 credits")).toBeVisible();

    // B04: 3 active booking cap
    for (const [offer, idx] of [
      ["o03", 0],
      ["o05", 0],
      ["o07", 0],
    ] as const) {
      await page.goto(`/book/${offer}`);
      await page.locator("section button").nth(idx).click();
      await page.getByRole("button", { name: "Review & Confirm Booking" }).click();
      await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();
      await expect(page.getByText("Session Booked Successfully!")).toBeVisible();
    }
    await page.goto("/book/o04");
    await page.getByRole("button", { name: "Review & Confirm Booking" }).click();
    await page.getByRole("button", { name: "Confirm Booking", exact: true }).click();
    await expect(
      page
        .getByRole("main")
        .getByText(
          "You already have 3 active bookings. Complete or cancel one first.",
        ),
    ).toBeVisible();

    // P06: Mentor completion persistence
    await selectMember(page, "m5");
    await page.goto("/mentor");
    const liveCard = page.locator("article", { hasText: "SS-LIVE-3001" });
    await liveCard.getByRole("button", { name: "Mark Completed" }).click();
    await page.getByRole("button", { name: "Complete & Earn Credits" }).click();
    await expect(liveCard.getByText("Completed")).toBeVisible();
    await page.reload();
    await expect(
      page.locator("article", { hasText: "SS-LIVE-3001" }).getByText("Completed"),
    ).toBeVisible();

    // P07: Rating persistence
    await selectMember(page, "m4");
    await page.goto("/sessions");
    const rohanCard = page.locator("article", { hasText: "SS-LIVE-3001" });
    await rohanCard.getByRole("button", { name: /Submit Rating/ }).click();
    await expect(rohanCard.getByText("Saved review (5/5)")).toBeVisible();
    await expect(rohanCard.getByRole("button", { name: /Submit Rating/ })).toHaveCount(0);
    await page.reload();
    await expect(
      page.locator("article", { hasText: "SS-LIVE-3001" }).getByText("Saved review (5/5)"),
    ).toBeVisible();

    // P08 + XSS Safety: Custom offer with script tag renders safely as literal text
    await page.goto("/mentor");
    await page.getByRole("button", { name: "Publish Offer to Marketplace" }).click();
    await expect(
      page.getByText("Title must be 3–80 characters.").first(),
    ).toBeVisible();

    const xssTitle = `<script>window.__xss=1</script> TS Testing`;
    await page.getByLabel("Skill Title").fill(xssTitle);
    await page.getByRole("button", { name: "Add Slot" }).click();
    await page.getByRole("button", { name: "Publish Offer to Marketplace" }).click();
    await expect(page.getByRole("heading", { name: xssTitle })).toBeVisible();
    await page.reload();
    await page.goto("/marketplace");
    await expect(page.getByRole("heading", { name: xssTitle })).toBeVisible();
    const xssFlag = await page.evaluate(
      () => (window as unknown as { __xss?: unknown }).__xss,
    );
    expect(xssFlag).toBeUndefined();

    // P12: Reset demo cancel vs confirm
    await page.getByRole("button", { name: "Reset demo data" }).click();
    await page.getByRole("button", { name: "Keep as is" }).click();
    await expect(page.getByRole("heading", { name: xssTitle })).toBeVisible();

    await page.getByRole("button", { name: "Reset demo data" }).click();
    await page.getByRole("button", { name: "Reset Demo", exact: true }).click();
    await expect(page.locator("#demo-member-select")).toHaveValue("m1");
    await expect(page.getByRole("heading", { name: xssTitle })).toHaveCount(0);

    // Mobile 360px navigation check
    await page.setViewportSize({ width: 360, height: 740 });
    await page
      .locator("nav[aria-label='Mobile Navigation']")
      .getByRole("link", { name: "Wallet" })
      .click();
    await expect(page).toHaveURL(/\/wallet$/);
    await expect(page.getByText("10 credits", { exact: true })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("P09: full browser context restart restores persisted LocalStorage data", async ({
    baseURL,
  }) => {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillswap-e2e-"));
    try {
      const context1 = await chromium.launchPersistentContext(userDataDir, {
        headless: true,
      });
      const page1 = await context1.newPage();
      await page1.goto(`${baseURL}/book/o01`);
      await page1.locator("section button", { hasText: "3 cr" }).nth(1).click();
      await page1.getByRole("button", { name: "Review & Confirm Booking" }).click();
      await page1.getByRole("button", { name: "Confirm Booking", exact: true }).click();
      await expect(page1.getByText("Session Booked Successfully!")).toBeVisible();
      await context1.close();

      const context2 = await chromium.launchPersistentContext(userDataDir, {
        headless: true,
      });
      const page2 = await context2.newPage();
      await page2.goto(`${baseURL}/wallet`);
      await expect(page2.getByText("7 credits")).toBeVisible();
      await context2.close();
    } finally {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    }
  });
});
