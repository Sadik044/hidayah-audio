import React, { useEffect, useState } from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import { useSearchParams, Link } from 'react-router-dom';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../components/common/Button';
import { SeriesShelf, ShelfSkeleton, seriesMetaText, shelfMetaText } from '../components/home/SeriesShelf';
import { fetchLibraryShelves, getCoverImageUrl, toBengaliDigits } from '../services/contentService';
import type { LibraryShelf } from '../services/contentService';

export const Browse: React.FC = () => {
  usePageMeta('ক্যাটাগরি ও সিরিজ');
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCategoryId = searchParams.get('category');

  const [shelves, setShelves] = useState<LibraryShelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // One request for all published series (+ episode stats), grouped by category
  const loadLibrary = async () => {
    setLoading(true);
    setError(null);
    const res = await fetchLibraryShelves();
    if (res.error) setError(res.error);
    setShelves(res.data || []);
    setLoading(false);
  };

  useEffect(() => {
    loadLibrary();
  }, []);

  const selectedShelf = selectedCategoryId
    ? shelves.find((sh) => sh.category.id === selectedCategoryId) || null
    : null;
  const totalSeries = shelves.reduce((n, sh) => n + sh.series.length, 0);
  const totalEpisodes = shelves.reduce((n, sh) => n + sh.episodeCount, 0);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171A18] dark:text-[#F3F4EF]">
          অডিও লাইব্রেরি
        </h1>
        <p className="text-sm text-[#777C77] dark:text-[#A4ADA6] mt-1">
          ইসলামিক অডিও সিরিজ, কুরআনি নসিহত, দোয়া ও জীবনঘনিষ্ঠ শিক্ষার সমাহার।
        </p>
      </div>

      {/* Error state alert */}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="ghost" size="sm" onClick={loadLibrary} className="gap-1.5 text-xs shrink-0">
            <RefreshCw className="h-3 w-3" />
            <span>আবার চেষ্টা করুন</span>
          </Button>
        </div>
      )}

      {/* Category Pills Filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
            !selectedCategoryId
              ? 'bg-[#176B50] text-white dark:bg-[#48A783] dark:text-[#101713]'
              : 'bg-[#F0F1ED] text-[#171A18] dark:bg-[#19231D] dark:text-[#F3F4EF] hover:bg-[#E6E7E2] dark:hover:bg-[#233128]'
          }`}
        >
          সকল বিষয়
        </button>

        {shelves.map(({ category: cat }) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSearchParams({ category: cat.id })}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
              selectedCategoryId === cat.id
                ? 'bg-[#176B50] text-white dark:bg-[#48A783] dark:text-[#101713]'
                : 'bg-[#F0F1ED] text-[#171A18] dark:bg-[#19231D] dark:text-[#F3F4EF] hover:bg-[#E6E7E2] dark:hover:bg-[#233128]'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Library — shelves for all topics, or a grid for one selected topic */}
      {loading && shelves.length === 0 ? (
        <div className="space-y-8 sm:space-y-12">
          <ShelfSkeleton />
          <ShelfSkeleton />
        </div>
      ) : selectedCategoryId ? (
        selectedShelf ? (
          <section className="space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg sm:text-xl font-bold text-[#171A18] dark:text-[#F3F4EF] truncate">
                {selectedShelf.category.name}
              </h2>
              <span className="text-xs text-[#777C77] dark:text-[#A4ADA6] shrink-0">
                {shelfMetaText(selectedShelf)}
              </span>
            </div>
            {selectedShelf.category.description && (
              <p className="text-sm text-[#777C77] dark:text-[#A4ADA6] leading-relaxed max-w-2xl">
                {selectedShelf.category.description}
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {selectedShelf.series.map((series) => (
                <Link key={series.id} to={`/series/${series.id}`} className="group space-y-2">
                  <div className="aspect-square w-full rounded-xl overflow-hidden bg-[#F0F1ED] dark:bg-[#19231D] relative shadow-xs">
                    <img
                      src={getCoverImageUrl(series.cover_image, 'thumb')}
                      alt={series.title}
                      width={300}
                      height={300}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/cover-placeholder.svg';
                      }}
                      className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
                    />
                  </div>
                  <div>
                    <h3 className="font-medium text-sm text-[#171A18] dark:text-[#F3F4EF] line-clamp-1 group-hover:text-[#176B50] dark:group-hover:text-[#48A783] transition-colors">
                      {series.title}
                    </h3>
                    <p className="text-xs text-[#777C77] dark:text-[#A4ADA6] truncate mt-0.5">
                      {seriesMetaText(series)}
                    </p>
                    {series.description && (
                      <p className="text-xs text-[#777C77] dark:text-[#A4ADA6] line-clamp-2 mt-1 leading-relaxed">
                        {series.description}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : (
          <div className="py-16 text-center space-y-2">
            <h3 className="text-sm font-medium text-[#171A18] dark:text-[#F3F4EF]">
              এই ক্যাটাগরিতে এখনো কোনো প্রকাশিত সিরিজ নেই
            </h3>
            <p className="text-xs text-[#777C77] dark:text-[#A4ADA6]">
              অন্য কোনো বিষয় নির্বাচন করুন অথবা পরে পুনরায় ব্রাউজ করুন।
            </p>
          </div>
        )
      ) : shelves.length > 0 ? (
        <div className="space-y-8 sm:space-y-12">
          <p className="text-xs text-[#777C77] dark:text-[#A4ADA6]">
            মোট {toBengaliDigits(totalSeries)} সিরিজ · {toBengaliDigits(totalEpisodes)} পর্ব
          </p>
          {shelves.map((shelf) => (
            <SeriesShelf key={shelf.category.id} shelf={shelf} showCounts />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center space-y-2">
          <h3 className="text-sm font-medium text-[#171A18] dark:text-[#F3F4EF]">
            বর্তমানে কোনো অডিও সিরিজ পাওয়া যায়নি
          </h3>
          <p className="text-xs text-[#777C77] dark:text-[#A4ADA6]">
            অন্য কোনো বিষয় নির্বাচন করুন অথবা পরে পুনরায় ব্রাউজ করুন।
          </p>
        </div>
      )}
    </div>
  );
};
