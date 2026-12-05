import React, { useEffect, useState } from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import { Link } from 'react-router-dom';
import { Play, AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../components/common/Button';
import { WelcomeBanner } from '../components/home/WelcomeBanner';
import { SeriesShelf, ShelfSkeleton, shelfMetaText, seriesMetaText } from '../components/home/SeriesShelf';
import {
  fetchFeaturedSeries,
  fetchLibraryShelves,
  getCoverImageUrl,
} from '../services/contentService';
import type { LibraryShelf, ShelfSeries } from '../services/contentService';
import type { Series } from '../types/database.types';

export const Home: React.FC = () => {
  usePageMeta('');
  const [featuredSeries, setFeaturedSeries] = useState<Series[]>([]);
  const [shelves, setShelves] = useState<LibraryShelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMessage(null);

    const [featuredRes, libraryRes] = await Promise.all([
      fetchFeaturedSeries(1),
      fetchLibraryShelves(),
    ]);

    if (featuredRes.error || libraryRes.error) {
      setErrorMessage(featuredRes.error || libraryRes.error);
    }

    setFeaturedSeries(featuredRes.data || []);
    setShelves(libraryRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Hero spotlight: featured series, otherwise the newest published series
  const allSeries: ShelfSeries[] = shelves.flatMap((sh) => sh.series);
  const newest = allSeries.reduce<ShelfSeries | null>(
    (best, s) => (!best || (s.created_at || '') > (best.created_at || '') ? s : best),
    null,
  );
  const featured: Series | null = featuredSeries.length > 0 ? featuredSeries[0] : null;
  const heroSeries: Series | null = featured || newest;
  const heroStats = heroSeries ? allSeries.find((s) => s.id === heroSeries.id) : undefined;

  return (
    <div className="space-y-8 sm:space-y-12">
      {/* 1. Premium Bismillah Welcome Banner */}
      <WelcomeBanner />

      {/* Error notification banner if any API failed */}
      {errorMessage && (
        <div className="p-3.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={loadData} className="gap-1.5 text-xs shrink-0">
            <RefreshCw className="h-3 w-3" />
            <span>পুনরায় চেষ্টা</span>
          </Button>
        </div>
      )}

      {/* 2. Featured Series Banner — Minimal Editorial Spotlight */}
      {loading ? (
        <div className="flex flex-col md:flex-row gap-8 items-center md:items-start animate-pulse">
          <div className="w-56 h-56 sm:w-64 sm:h-64 md:w-72 md:h-72 aspect-square rounded-2xl bg-[#F0F1ED] dark:bg-[#19231D]" />
          <div className="flex-1 space-y-4 w-full">
            <div className="h-4 w-24 bg-[#F0F1ED] dark:bg-[#19231D] rounded" />
            <div className="h-8 w-3/4 bg-[#F0F1ED] dark:bg-[#19231D] rounded" />
            <div className="h-16 w-full bg-[#F0F1ED] dark:bg-[#19231D] rounded" />
            <div className="h-10 w-36 bg-[#F0F1ED] dark:bg-[#19231D] rounded" />
          </div>
        </div>
      ) : heroSeries ? (
        <section className="pt-1">
          <div className="flex flex-col md:flex-row items-center md:items-start gap-8 md:gap-12">
            {/* Actual Square Cover Artwork from Supabase */}
            <div className="w-56 h-56 sm:w-64 sm:h-64 md:w-72 md:h-72 aspect-square shrink-0 rounded-2xl overflow-hidden bg-[#F0F1ED] dark:bg-[#19231D] relative shadow-sm">
              <img
                src={getCoverImageUrl(heroSeries.cover_image)}
                alt={heroSeries.title}
                width={288}
                height={288}
                fetchPriority="high"
                decoding="async"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/cover-placeholder.svg';
                }}
                className="w-full h-full object-cover transition-transform duration-300 hover:scale-102"
              />
            </div>

            {/* Editorial Content on Right (Stacked on Mobile) */}
            <div className="flex-1 min-w-0 space-y-3.5 text-center md:text-left">
              {heroSeries.category && (
                <span className="text-xs uppercase tracking-wider text-[#176B50] dark:text-[#48A783] font-medium block">
                  {heroSeries.category.name}
                </span>
              )}

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#171A18] dark:text-[#F3F4EF] leading-snug">
                {heroSeries.title}
              </h1>

              {heroStats && (
                <p className="text-xs sm:text-sm text-[#777C77] dark:text-[#A4ADA6]">
                  {seriesMetaText(heroStats)}
                </p>
              )}

              {/* Clean line-clamp 2 to 3 lines */}
              {heroSeries.description && (
                <p className="text-sm sm:text-base text-[#777C77] dark:text-[#A4ADA6] leading-relaxed line-clamp-2 sm:line-clamp-3 max-w-xl">
                  {heroSeries.description}
                </p>
              )}

              <div className="pt-2 sm:pt-3 flex flex-wrap items-center justify-center md:justify-start gap-3 sm:gap-4">
                <Link to={`/series/${heroSeries.id}`}>
                  <Button variant="primary" size="md" className="gap-2 px-6 py-2.5 font-medium shadow-xs">
                    <Play className="h-4 w-4 fill-current ml-0.5" />
                    <span>শোনা শুরু করুন</span>
                  </Button>
                </Link>
                <Link
                  to="/browse"
                  className="text-sm font-medium text-[#777C77] dark:text-[#A4ADA6] hover:text-[#171A18] dark:hover:text-[#F3F4EF] transition-colors py-2 px-1"
                >
                  সকল সিরিজ দেখুন
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="py-12 text-center max-w-md mx-auto space-y-3">
          <h1 className="text-2xl font-bold text-[#171A18] dark:text-[#F3F4EF]">
            সহীহ জ্ঞানের নূর অন্তরে
          </h1>
          <p className="text-sm text-[#777C77] dark:text-[#A4ADA6] leading-relaxed">
            কুরআন ও সুন্নাহর ভিত্তিতে বিশুদ্ধ আলোচনা ও ধারাবাহিক অডিও শুনুন।
          </p>
          <div className="pt-2">
            <Link to="/browse">
              <Button variant="primary" size="sm">
                ক্যাটাগরি ব্রাউজ করুন
              </Button>
            </Link>
          </div>
        </section>
      )}

      {/* Category shelves — one horizontal row per non-empty category */}
      {loading && shelves.length === 0 ? (
        <div className="space-y-8 sm:space-y-12">
          <ShelfSkeleton />
          <ShelfSkeleton />
        </div>
      ) : shelves.length > 0 ? (
        <div className="space-y-8 sm:space-y-12">
          {shelves.map((shelf) => (
            <SeriesShelf key={shelf.category.id} shelf={shelf} />
          ))}
        </div>
      ) : (
        null
      )}

      {/* Topic tiles */}
      {shelves.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-[#171A18] dark:text-[#F3F4EF]">
              বিষয় অনুযায়ী
            </h2>
            <Link
              to="/browse"
              className="text-xs text-[#777C77] dark:text-[#A4ADA6] hover:text-[#171A18] dark:hover:text-[#F3F4EF] transition-colors"
            >
              সকল বিষয়
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            {shelves.map((shelf) => (
              <Link
                key={shelf.category.id}
                to={`/browse?category=${shelf.category.id}`}
                className="rounded-xl px-4 py-3 bg-[#F0F1ED] dark:bg-[#19231D] hover:bg-[#E6E7E2] dark:hover:bg-[#233128] transition-colors"
              >
                <span className="block text-sm font-medium text-[#171A18] dark:text-[#F3F4EF] truncate">
                  {shelf.category.name}
                </span>
                <span className="block text-xs text-[#777C77] dark:text-[#A4ADA6] mt-0.5">
                  {shelfMetaText(shelf)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
