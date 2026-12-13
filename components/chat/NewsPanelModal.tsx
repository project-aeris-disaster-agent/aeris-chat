"use client";

import React from "react";
import {
  Newspaper,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  Loader2,
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/ui/sheet";
import { AdBanner } from "@/components/chat/BottomNavBar";
import { useNews } from "@/hooks/useNews";
import type { NewsItem } from "@/lib/news/rss";

interface NewsPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PAGE_SIZE = 15;

type CategoryFilter = "all" | "disaster" | "general";
type SortOrder = "newest" | "oldest";

const CATEGORY_OPTIONS: Array<{ value: CategoryFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "disaster", label: "Alerts" },
  { value: "general", label: "General" },
];

function timeValue(item: NewsItem): number {
  return item.publishedAt ? new Date(item.publishedAt).getTime() : 0;
}

function relativeTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return formatDistanceToNow(date, { addSuffix: true });
  } catch {
    return "";
  }
}

function NewsCard({ item }: { item: NewsItem }) {
  return (
    <a
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      className="aeris-row group flex gap-3 p-3 transition-colors hover:border-aeris-rim"
    >
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          className="h-16 w-16 shrink-0 rounded-[10px] bg-aeris-elev object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : null}

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-chrome">
          {item.isDisaster && (
            <span className="aeris-kicker px-2 py-0.5" data-tone="warm">
              <AlertTriangle className="h-3 w-3" />
              Alert
            </span>
          )}
          <span className="font-extrabold text-aeris-ink2">{item.source}</span>
          {item.publishedAt && (
            <>
              <span className="text-muted-foreground/50">·</span>
              <span className="text-muted-foreground">{relativeTime(item.publishedAt)}</span>
            </>
          )}
        </div>

        <h3 className="text-body-sm font-extrabold leading-snug text-aeris-text line-clamp-2 group-hover:text-aeris-accent">
          {item.title}
        </h3>

        {item.summary && (
          <p className="mt-1 text-chrome font-semibold leading-relaxed text-aeris-muted line-clamp-2">
            {item.summary}
          </p>
        )}
      </div>

      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-foreground" />
    </a>
  );
}

function FeedSkeleton() {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="aeris-row flex gap-3 p-3">
          <div className="aeris-skeleton h-16 w-16 shrink-0" />
          <div className="flex-1 space-y-2 py-1">
            <div className="aeris-skeleton h-3 w-1/3" />
            <div className="aeris-skeleton h-4 w-full" />
            <div className="aeris-skeleton h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function NewsPanelModal({ isOpen, onClose }: NewsPanelModalProps) {
  const { items, isLoading, isFetching, isError, refetch, fetchedAt } = useNews(isOpen);
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);
  const [category, setCategory] = React.useState<CategoryFilter>("disaster");
  const [source, setSource] = React.useState<string>("all");
  const [sortOrder, setSortOrder] = React.useState<SortOrder>("newest");

  // Reset to disaster-first defaults whenever the panel is reopened.
  React.useEffect(() => {
    if (isOpen) {
      setVisibleCount(PAGE_SIZE);
      setCategory("disaster");
      setSource("all");
      setSortOrder("newest");
    }
  }, [isOpen]);

  // Reset pagination whenever a filter/sort changes.
  React.useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [category, source, sortOrder]);

  // Distinct outlet names for the source dropdown.
  const sourceOptions = React.useMemo(() => {
    return Array.from(new Set(items.map((i) => i.source))).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [items]);

  // Reset the source filter if the selected outlet is no longer present.
  React.useEffect(() => {
    if (source !== "all" && !sourceOptions.includes(source)) setSource("all");
  }, [source, sourceOptions]);

  const filtered = React.useMemo(() => {
    let result = items;
    if (category === "disaster") result = result.filter((i) => i.isDisaster);
    else if (category === "general") result = result.filter((i) => !i.isDisaster);
    if (source !== "all") result = result.filter((i) => i.source === source);

    const sorted = [...result].sort((a, b) =>
      sortOrder === "newest" ? timeValue(b) - timeValue(a) : timeValue(a) - timeValue(b),
    );
    return sorted;
  }, [items, category, source, sortOrder]);

  if (!isOpen) return null;

  const visible = filtered.slice(0, visibleCount);
  // Only split into sections in the unfiltered "All" view; otherwise show a flat list.
  const grouped = category === "all" && source === "all";
  const disasterItems = grouped ? visible.filter((i) => i.isDisaster) : [];
  const generalItems = grouped ? visible.filter((i) => !i.isDisaster) : visible;
  const hasMore = visibleCount < filtered.length;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="News"
      subtitle="Disaster updates and national headlines"
      icon={Newspaper}
      size="md"
      tall
      closeLabel="Close news panel"
      bodyClassName="flex flex-col p-0"
      headerActions={
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="aeris-round"
          aria-label="Refresh news"
          title="Refresh"
        >
          <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} aria-hidden />
        </button>
      }
    >
          {/* Filters */}
          {!isLoading && !isError && items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-aeris-border px-4 py-2.5 flex-shrink-0">
              <div className="aeris-seg">
                {CATEGORY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCategory(opt.value)}
                    aria-pressed={category === opt.value}
                    className="aeris-seg-btn min-h-[2.25rem] px-3 text-chrome"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="ml-auto flex items-center gap-1.5">
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  aria-label="Filter by source"
                  className="aeris-input h-9 max-w-[9rem] truncate px-2 text-chrome"
                >
                  <option value="all">All sources</option>
                  {sourceOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((o) => (o === "newest" ? "oldest" : "newest"))
                  }
                  className="aeris-btn-soft min-h-[2.25rem] px-2.5 text-chrome"
                  title={sortOrder === "newest" ? "Newest first" : "Oldest first"}
                  aria-label="Toggle sort order"
                >
                  {sortOrder === "newest" ? (
                    <ArrowDownWideNarrow className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowUpWideNarrow className="h-3.5 w-3.5" />
                  )}
                  {sortOrder === "newest" ? "Newest" : "Oldest"}
                </button>
              </div>
            </div>
          )}

          {/* Feed */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
            <AdBanner className="mb-3" />
            {isLoading ? (
              <FeedSkeleton />
            ) : isError ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <AlertTriangle className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm font-medium text-foreground">
                  Couldn&apos;t load the news feed
                </p>
                <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Check your connection and try again.
                </p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="aeris-btn-soft mt-1"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <Newspaper className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm font-medium text-foreground">No news right now</p>
                <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Pull to refresh in a few minutes.
                </p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <Newspaper className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm font-medium text-foreground">No matching stories</p>
                <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Try a different filter or source.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {disasterItems.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="aeris-label flex items-center gap-1.5 text-aeris-warn">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Disaster updates
                    </h4>
                    {disasterItems.map((item) => (
                      <NewsCard key={item.id} item={item} />
                    ))}
                  </section>
                )}

                {generalItems.length > 0 && (
                  <section className="space-y-2.5">
                    {grouped && (
                      <h4 className="aeris-label">
                        Latest news
                      </h4>
                    )}
                    {generalItems.map((item) => (
                      <NewsCard key={item.id} item={item} />
                    ))}
                  </section>
                )}

                {hasMore && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    className="aeris-btn-soft w-full"
                  >
                    Load more
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-aeris-border px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex-shrink-0">
            <p className="flex items-center gap-1.5 text-chrome font-semibold leading-snug text-aeris-muted">
              {isFetching && <Loader2 className="h-3 w-3 animate-spin" />}
              Aggregated from PAGASA coverage, GMA, ABS-CBN, One News, and other PH
              outlets. Always follow PAGASA, PHIVOLCS, and NDRRMC for official advisories.
            </p>
          </div>
    </Sheet>
  );
}
