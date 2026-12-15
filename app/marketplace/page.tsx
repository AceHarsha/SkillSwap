"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Briefcase,
  Clock,
  Code2,
  Compass,
  FileSpreadsheet,
  Languages,
  MessageSquare,
  Music,
  Palette,
  Search,
  Star,
  User,
  X,
} from "lucide-react";
import { useSkillSwap } from "@/components/SkillSwapProvider";
import { EmptyState } from "@/components/EmptyState";
import { OFFER_CATEGORIES, OFFER_LEVELS, type OfferCategory } from "@/lib/domain/policy";
import { selectMarketplaceOffers, type MarketplaceSort } from "@/lib/domain/selectors";
import { formatLocalDateTime } from "@/lib/domain/format";

function CategoryTile({ category }: { category: OfferCategory }) {
  const iconMap: Record<OfferCategory, React.ReactNode> = {
    Programming: <Code2 className="h-4 w-4 text-[#1B6485]" />,
    Design: <Palette className="h-4 w-4 text-[#14604F]" />,
    Languages: <Languages className="h-4 w-4 text-[#1B6485]" />,
    Music: <Music className="h-4 w-4 text-[#B51B45]" />,
    Communication: <MessageSquare className="h-4 w-4 text-[#1B6485]" />,
    Productivity: <FileSpreadsheet className="h-4 w-4 text-[#14604F]" />,
    Academics: <BookOpen className="h-4 w-4 text-[#1B6485]" />,
    Creative: <Compass className="h-4 w-4 text-[#14604F]" />,
    Career: <Briefcase className="h-4 w-4 text-[#1B6485]" />,
    Other: <Compass className="h-4 w-4 text-[#37525C]" />,
  };
  return (
    <span className="neo-tile flex h-9 w-9 shrink-0 items-center justify-center">
      {iconMap[category]}
    </span>
  );
}

export default function MarketplacePage() {
  const { hydrated, state, nowMs } = useSkillSwap();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [level, setLevel] = useState<string>("All");
  const [sortBy, setSortBy] = useState<MarketplaceSort>("cost-asc");

  const offers = useMemo(() => {
    if (!state) return [];
    return selectMarketplaceOffers(state, {
      search,
      category,
      level,
      sortBy,
      selectedMemberId: state.selectedMemberId,
      nowMs,
    });
  }, [state, search, category, level, sortBy, nowMs]);

  const totalOffers = state?.offers.length ?? 0;

  function clearFilters() {
    setSearch("");
    setCategory("All");
    setLevel("All");
    setSortBy("cost-asc");
  }

  const usedCategories = useMemo(() => {
    if (!state) return [...OFFER_CATEGORIES];
    const present = new Set(state.offers.map((o) => o.category));
    return OFFER_CATEGORIES.filter((c) => present.has(c));
  }, [state]);

  return (
    <div className="space-y-6">
      <section className="glass-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#102C39] sm:text-3xl">
              Skill Marketplace
            </h1>
            <p className="mt-1 text-sm text-[#37525C]">
              Search by skill title or mentor, filter by category and level, and
              book an available 30 or 60-minute slot.
            </p>
          </div>
          <div className="neo-pill px-3.5 py-1.5 text-xs font-bold text-[#102C39]">
            {hydrated ? `Showing ${offers.length} of ${totalOffers} offers` : "Loading..."}
          </div>
        </div>

        {/* Search, Level, and Sort Controls */}
        <div className="mt-5 grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#37525C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or mentor name..."
              aria-label="Search skill offers"
              className="input-field min-h-[44px] w-full py-2 pr-9 pl-10 text-sm"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#37525C] hover:bg-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="md:col-span-3">
            <label htmlFor="filter-level" className="sr-only">
              Filter by level
            </label>
            <select
              id="filter-level"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              aria-label="Filter by level"
              className="input-field min-h-[44px] w-full px-3 py-2 text-sm font-semibold"
            >
              <option value="All">All Levels</option>
              {OFFER_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label htmlFor="sort-offers" className="sr-only">
              Sort offers
            </label>
            <select
              id="sort-offers"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MarketplaceSort)}
              aria-label="Sort offers"
              className="input-field min-h-[44px] w-full px-3 py-2 text-sm font-semibold"
            >
              <option value="cost-asc">Sort: Cost (Low to High)</option>
              <option value="cost-desc">Sort: Cost (High to Low)</option>
              <option value="rating-high">Sort: Rating (Highest First)</option>
              <option value="rating-low">Sort: Rating (Lowest First)</option>
            </select>
          </div>
        </div>

        {/* Category Neumorphic Pills */}
        <div
          role="tablist"
          aria-label="Filter by category"
          className="mt-4 flex flex-wrap items-center gap-2"
        >
          {["All", ...usedCategories].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold sm:text-sm ${
                  active ? "neo-pill-active" : "neo-pill"
                }`}
              >
                {cat}
              </button>
            );
          })}

          {(search || category !== "All" || level !== "All") ? (
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto text-xs font-semibold text-[#1B6485] underline-offset-4 hover:underline"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </section>

      {!hydrated ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="glass-surface h-64 animate-pulse p-5" />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <EmptyState
          illustration="search"
          title="No matching skill offers"
          description="No offers matched your combined search, category, and level filters."
          actionLabel="Clear all filters"
          onAction={clearFilters}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((item) => {
            const { offer } = item;
            const nextSlot = item.openSlots[0] ?? null;

            return (
              <article
                key={offer.id}
                className="glass-surface card-lift flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <CategoryTile category={offer.category} />
                      <div>
                        <span className="text-xs font-bold text-[#1B6485]">
                          {offer.category}
                        </span>
                        <div className="text-[11px] font-medium text-[#37525C]">
                          {offer.level} · {offer.durationMinutes} min
                        </div>
                      </div>
                    </div>

                    <span className="tabular-nums rounded-full border border-[#247BA0]/20 bg-white/85 px-2.5 py-1 text-xs font-extrabold text-[#102C39]">
                      {offer.cost} {offer.cost === 1 ? "cr" : "cr"}
                    </span>
                  </div>

                  <h2 className="mt-3.5 text-lg font-bold text-[#102C39]">
                    {offer.title}
                  </h2>

                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#37525C]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#102C39]">
                      <User className="h-3.5 w-3.5 text-[#247BA0]" />
                      {item.mentorName}
                    </span>

                    <span className="tabular-nums inline-flex items-center gap-1 font-semibold">
                      <Star
                        className={`h-3.5 w-3.5 ${
                          item.averageRating !== null
                            ? "fill-[#247BA0] text-[#1B6485]"
                            : "text-[#37525C]/45"
                        }`}
                      />
                      {item.averageRating !== null
                        ? `${item.ratingFormatted} (${item.ratingCount})`
                        : "Not rated yet"}
                    </span>
                  </div>

                  {offer.description ? (
                    <p className="mt-2.5 line-clamp-2 text-sm text-[#37525C]">
                      {offer.description}
                    </p>
                  ) : null}
                </div>

                <div className="mt-5 border-t border-[#247BA0]/12 pt-3.5">
                  <div className="flex items-center justify-between text-xs">
                    {item.isFullyBooked ? (
                      <span className="rounded-full border border-[#FF1654]/25 bg-[#FF1654]/10 px-2.5 py-0.5 font-bold text-[#B51B45]">
                        Fully Booked
                      </span>
                    ) : (
                      <span className="tabular-nums rounded-full border border-[#70C1B3]/50 bg-[#B2DBBF]/45 px-2.5 py-0.5 font-bold text-[#14604F]">
                        {item.openSlotCount} open{" "}
                        {item.openSlotCount === 1 ? "slot" : "slots"}
                      </span>
                    )}

                    {nextSlot ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#37525C]">
                        <Clock className="h-3 w-3 text-[#247BA0]" />
                        {formatLocalDateTime(nextSlot.startMs)}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3">
                    {item.isOwnOffer ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-[#247BA0]/20 bg-[#F3FFBD]/80 px-2.5 py-1 text-xs font-bold text-[#4B4200]">
                          Your offer
                        </span>
                        <Link
                          href="/mentor"
                          className="btn-secondary inline-flex min-h-[40px] items-center px-3.5 py-1.5 text-xs font-semibold"
                        >
                          Manage in Desk
                        </Link>
                      </div>
                    ) : item.isFullyBooked ? (
                      <button
                        type="button"
                        disabled
                        className="btn-secondary min-h-[44px] w-full cursor-not-allowed px-4 py-2 text-sm font-semibold opacity-60"
                      >
                        Fully Booked
                      </button>
                    ) : (
                      <Link
                        href={`/book/${offer.id}`}
                        className="btn-primary flex min-h-[44px] w-full items-center justify-center px-4 py-2 text-sm font-semibold"
                      >
                        Pick Slot &amp; Book
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
