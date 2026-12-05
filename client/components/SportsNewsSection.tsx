import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, ExternalLink, RefreshCw, TrendingUp, ChevronRight, AlertCircle } from 'lucide-react';
import { ESPN_FEEDS, DEFAULT_ESPN_FEED, relativeTime, type NewsArticle } from '@shared/espn-news';
import { useNews } from '@/hooks/useNews';
import SnapshotBadge from '@/components/SnapshotBadge';

/**
 * Latest sports news, sourced live from ESPN.
 *
 * Every card links to the original story on ESPN — this section is a reader,
 * not a publisher, so the headline, art and byline are shown and the click
 * goes to the source. What we add is the league switching and the shared
 * visual language of the rest of the site.
 */

function SkeletonCard({ wide = false }: { wide?: boolean }) {
  return (
    <div
      className={`animate-pulse rounded-2xl border border-[#1e2940] bg-[#0f172e] ${
        wide ? 'h-[420px]' : 'h-28'
      }`}
    />
  );
}

function SourceLine({
  source,
  snapshot,
  refreshing,
  onRefresh,
}: {
  source: string | null;
  snapshot: ReturnType<typeof useNews>['snapshot'];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="flex items-center gap-2 text-[11px] text-gray-500">
      <span>via ESPN</span>
      {source && source !== 'server' && (
        <span className="text-gray-600">· {source === 'snapshot' ? 'cached' : source}</span>
      )}
      <SnapshotBadge source={source as never} info={snapshot} />
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        className="ml-1 inline-flex items-center gap-1 hover:text-[#00ff88] transition disabled:opacity-40"
        title="Refresh news"
      >
        <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
        {refreshing ? 'Refreshing' : 'Refresh'}
      </button>
    </div>
  );
}

function FeaturedCard({ article }: { article: NewsArticle }) {
  const time = relativeTime(article.published);
  return (
    <motion.a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      initial={{ opacity: 0, scale: 0.98 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4 }}
      whileHover={{ y: -4 }}
      className="lg:col-span-2 group relative block overflow-hidden rounded-3xl border border-[#1e2940] bg-[#0f172e]"
    >
      {article.image ? (
        <img
          src={article.image}
          alt={article.headline}
          loading="lazy"
          className="h-[420px] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="h-[420px] w-full bg-gradient-to-br from-[#141d2f] to-[#0a1128]" />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-[#0a1128] via-[#0a1128]/70 to-transparent" />

      <div className="absolute bottom-0 left-0 right-0 p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-red-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
            Top story
          </span>
          <span className="rounded-full border border-[#00ff88]/40 bg-[#00ff88]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#00ff88]">
            {article.feedLabel}
          </span>
        </div>

        <h3 className="max-w-2xl text-xl font-black leading-snug text-white sm:text-2xl">
          {article.headline}
        </h3>

        {article.description && (
          <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-gray-300">{article.description}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400">
          {article.byline && <span>{article.byline}</span>}
          {time && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> {time}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[#00ff88]">
            Read on ESPN <ExternalLink className="h-3 w-3" />
          </span>
        </div>
      </div>
    </motion.a>
  );
}

function ArticleCard({ article, index }: { article: NewsArticle; index: number }) {
  const time = relativeTime(article.published);
  return (
    <motion.a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      initial={{ opacity: 0, x: 8 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3) }}
      whileHover={{ x: 4 }}
      className="group flex gap-3 rounded-2xl border border-[#1e2940] bg-[#0f172e] p-3 transition hover:border-[#00ff88]/40"
    >
      {article.image ? (
        <img
          src={article.image}
          alt=""
          loading="lazy"
          className="h-20 w-28 flex-shrink-0 rounded-xl object-cover"
        />
      ) : (
        <div className="h-20 w-28 flex-shrink-0 rounded-xl bg-[#141d2f]" />
      )}

      <div className="min-w-0 flex-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#00ff88]">
          {article.feedLabel}
        </span>
        <h4 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-gray-100 group-hover:text-white">
          {article.headline}
        </h4>
        <div className="mt-1.5 flex items-center gap-1 text-[10px] text-gray-500">
          <Clock className="h-3 w-3" />
          {time || 'recently'}
        </div>
      </div>
    </motion.a>
  );
}

export default function SportsNewsSection() {
  const [feedId, setFeedId] = useState<string>(DEFAULT_ESPN_FEED.id);
  const { articles, loading, refreshing, error, source, snapshot, updatedAt, refetch } = useNews(feedId);

  const activeFeed = useMemo(
    () => ESPN_FEEDS.find((f) => f.id === feedId) ?? DEFAULT_ESPN_FEED,
    [feedId],
  );

  const [featured, ...rest] = articles;
  const latest = rest.slice(0, 4);
  // The ticker summarises whatever is on screen; it is not a separate feed.
  const ticker = articles.slice(0, 6);

  return (
    <section className="mx-auto max-w-7xl px-4 py-16">
      {/* Headline ticker — real headlines, newest first. */}
      {ticker.length > 0 && (
        <div className="mb-10 flex items-center gap-4 overflow-hidden rounded-2xl border border-[#00ff88]/25 bg-gradient-to-r from-[#00ff88]/10 to-cyan-500/10 p-3">
          <div className="flex flex-shrink-0 items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#00ff88]" />
            <span className="text-xs font-bold">LATEST</span>
          </div>
          <div className="relative flex-1 overflow-hidden">
            <motion.div
              animate={{ x: ['0%', '-50%'] }}
              transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
              className="flex gap-8 whitespace-nowrap"
            >
              {[...ticker, ...ticker].map((a, i) => (
                <span key={`${a.id}-${i}`} className="text-xs text-gray-300">
                  {a.headline}
                </span>
              ))}
            </motion.div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-black sm:text-4xl">Latest Sports News</h2>
          <p className="mt-2 text-sm text-gray-400">
            Breaking stories, transfers and match reports from ESPN.
          </p>
          <div className="mt-2">
            <SourceLine
              source={source}
              snapshot={snapshot}
              refreshing={refreshing}
              onRefresh={refetch}
            />
          </div>
        </div>

        <a
          href={`https://www.espn.com/${activeFeed.sport === 'soccer' ? 'soccer' : activeFeed.league}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-sm text-[#00ff88] transition hover:text-[#00ff88]/80"
        >
          All {activeFeed.label} news <ChevronRight className="h-4 w-4" />
        </a>
      </div>

      {/* Category filter — switches the feed, which is a real request. */}
      <div className="mb-8 flex flex-wrap gap-2">
        {ESPN_FEEDS.map((feed) => {
          const active = feed.id === feedId;
          return (
            <button
              key={feed.id}
              type="button"
              onClick={() => setFeedId(feed.id)}
              aria-pressed={active}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-[#00ff88] text-[#0a1128]'
                  : 'border border-[#1e2940] bg-[#0f172e] text-gray-300 hover:border-[#00ff88]/50 hover:text-white'
              }`}
            >
              {feed.label}
            </button>
          );
        })}
      </div>

      {/* Loading */}
      {loading && (
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <SkeletonCard wide />
          </div>
          <div className="space-y-4">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        </div>
      )}

      {/* Error — says what happened rather than showing placeholder stories. */}
      {!loading && error && articles.length === 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
          <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-400" />
          <div>
            <p className="text-sm font-semibold text-amber-200">News could not be loaded</p>
            <p className="mt-1 text-xs text-gray-400">{error}</p>
            <button
              type="button"
              onClick={refetch}
              className="mt-3 rounded-full border border-amber-400/40 px-3 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/10"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Empty but healthy: the off-season for this competition. */}
      {!loading && !error && articles.length === 0 && (
        <div className="rounded-2xl border border-[#1e2940] bg-[#0f172e] p-8 text-center">
          <p className="text-sm font-semibold text-gray-200">No stories for {activeFeed.label} right now</p>
          <p className="mt-1 text-xs text-gray-500">
            ESPN has not published anything for this competition recently. Try another league.
          </p>
        </div>
      )}

      {/* Stories */}
      {!loading && articles.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-3">
          {featured && <FeaturedCard article={featured} />}
          <div className="space-y-4">
            {latest.map((article, i) => (
              <ArticleCard key={article.id} article={article} index={i} />
            ))}
          </div>
        </div>
      )}

      <p className="mt-6 text-[10px] text-gray-600">
        Headlines, images and bylines are published by ESPN and remain ESPN's copyright.
        {updatedAt ? ` Last updated ${new Date(updatedAt).toLocaleTimeString()}.` : ''}
      </p>
    </section>
  );
}
