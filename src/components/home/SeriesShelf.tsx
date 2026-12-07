import React from 'react';
import { Link } from 'react-router-dom';
import { getCoverImageUrl, toBengaliDigits } from '../../services/contentService';
import type { LibraryShelf, ShelfSeries } from '../../services/contentService';

export const seriesMetaText = (s: ShelfSeries): string =>
  `${toBengaliDigits(s.episodeCount)} পর্ব · ${toBengaliDigits(s.totalMinutes)} মিনিট`;

export const shelfMetaText = (shelf: LibraryShelf): string =>
  `${toBengaliDigits(shelf.series.length)} সিরিজ · ${toBengaliDigits(shelf.episodeCount)} পর্ব`;

const ShelfCard: React.FC<{ series: ShelfSeries }> = ({ series }) => (
  <Link
    to={`/series/${series.id}`}
    className="group shrink-0 snap-start w-[132px] sm:w-[160px] lg:w-[176px] space-y-2"
  >
    <div className="aspect-square w-full rounded-2xl overflow-hidden bg-[#F0F1ED] dark:bg-[#19231D] relative shadow-xs">
      <img
        src={getCoverImageUrl(series.cover_image, 'thumb')}
        alt={series.title}
        width={176}
        height={176}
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
    </div>
  </Link>
);

interface SeriesShelfProps {
  shelf: LibraryShelf;
  /** Show "N সিরিজ · N পর্ব" instead of the "সব দেখুন" link. */
  showCounts?: boolean;
}

export const SeriesShelf: React.FC<SeriesShelfProps> = ({ shelf, showCounts = false }) => (
  <section className="space-y-3.5">
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-lg sm:text-xl font-bold text-[#171A18] dark:text-[#F3F4EF] truncate">
        {shelf.category.name}
      </h2>
      {showCounts ? (
        <span className="text-xs text-[#777C77] dark:text-[#A4ADA6] shrink-0">{shelfMetaText(shelf)}</span>
      ) : (
        <Link
          to={`/browse?category=${shelf.category.id}`}
          className="text-xs text-[#777C77] dark:text-[#A4ADA6] hover:text-[#171A18] dark:hover:text-[#F3F4EF] transition-colors shrink-0"
        >
          সব দেখুন
        </Link>
      )}
    </div>
    <div className="flex gap-4 sm:gap-6 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1 scrollbar-none">
      {shelf.series.map((s) => (
        <ShelfCard key={s.id} series={s} />
      ))}
    </div>
  </section>
);

export const ShelfSkeleton: React.FC = () => (
  <div className="space-y-3.5 animate-pulse">
    <div className="h-5 w-40 bg-[#F0F1ED] dark:bg-[#19231D] rounded" />
    <div className="flex gap-4 sm:gap-6 overflow-hidden">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="shrink-0 w-[132px] sm:w-[160px] lg:w-[176px] space-y-2">
          <div className="aspect-square rounded-2xl bg-[#F0F1ED] dark:bg-[#19231D]" />
          <div className="h-4 w-3/4 bg-[#F0F1ED] dark:bg-[#19231D] rounded" />
        </div>
      ))}
    </div>
  </div>
);
