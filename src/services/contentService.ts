import { getCoverImageUrl } from '../lib/supabase';
import { publicDb as supabase } from '../lib/publicDb';
import type { Category, Series, Episode } from '../types/database.types';
import { normalizeBn, precomposeBn } from '../lib/bnText';

export interface ServiceResult<T> {
  data: T | null;
  error: string | null;
}

export { getCoverImageUrl };

/**
 * Sanitizes search input to prevent PostgREST filter injection, syntax breaking,
 * and LIKE wildcard denial-of-service, while safely preserving English and Bengali search terms.
 */
export function sanitizeSearchQuery(input: string): string {
  if (!input || typeof input !== 'string') return '';
  return normalizeBn(input)
    .slice(0, 100)                      // Enforce reasonable length limit
    .replace(/[(),."'\\]/g, ' ')        // PostgREST structural delimiters replaced with spaces
    .replace(/[%_]/g, '')                // Strip LIKE wildcard operators
    .replace(/\s+/g, ' ')                // Collapse consecutive whitespace
    .trim();
}

/**
 * In-memory category cache with 5-minute TTL to prevent redundant
 * database queries when navigating or filtering.
 */
let cachedCategories: { data: Category[]; timestamp: number } | null = null;

/**
 * Explicitly invalidates the in-memory categories cache.
 * Must be invoked whenever categories are created, updated, or deleted.
 */
export function invalidateCategoriesCache(): void {
  cachedCategories = null;
}

/**
 * Fetches all categories ordered alphabetically by name.
 * Uses 5-minute in-memory cache for instant UI rendering across routes.
 */
export async function fetchCategories(): Promise<ServiceResult<Category[]>> {
  if (cachedCategories && Date.now() - cachedCategories.timestamp < 5 * 60 * 1000) {
    return { data: cachedCategories.data, error: null };
  }

  try {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching categories:', error.message);
      return { data: cachedCategories ? cachedCategories.data : [], error: 'ক্যাটাগরি তালিকা লোড করা সম্ভব হয়নি।' };
    }

    const result = data || [];
    cachedCategories = { data: result, timestamp: Date.now() };

    return { data: result, error: null };
  } catch (err) {
    console.error('Unexpected error fetching categories:', err);
    return { data: cachedCategories ? cachedCategories.data : [], error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

/**
 * Fetches featured series that are explicitly published.
 */
export async function fetchFeaturedSeries(limit = 4): Promise<ServiceResult<Series[]>> {
  try {
    const { data, error } = await supabase
      .from('series')
      .select('*, category:category_id(*)')
      .eq('published', true)
      .eq('featured', true)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching featured series:', error.message);
      return { data: [], error: 'ফিচার্ড সিরিজ লোড করা সম্ভব হয়নি।' };
    }

    return { data: (data as Series[]) || [], error: null };
  } catch (err) {
    console.error('Unexpected error fetching featured series:', err);
    return { data: [], error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

/**
 * Fetches recent series that are explicitly published.
 */
export async function fetchRecentSeries(limit = 6): Promise<ServiceResult<Series[]>> {
  try {
    const { data, error } = await supabase
      .from('series')
      .select('*, category:category_id(*)')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching recent series:', error.message);
      return { data: [], error: 'সাম্প্রতিক সিরিজ লোড করা সম্ভব হয়নি।' };
    }

    return { data: (data as Series[]) || [], error: null };
  } catch (err) {
    console.error('Unexpected error fetching recent series:', err);
    return { data: [], error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

export interface SeriesListFilter {
  categoryId?: string | null;
  search?: string;
}

/**
 * Fetches series list with optional category filter.
 * Strictly enforces published = true.
 */
export async function fetchSeriesList(filter?: SeriesListFilter): Promise<ServiceResult<Series[]>> {
  try {
    let query = supabase
      .from('series')
      .select('*, category:category_id(*)')
      .eq('published', true)
      .order('created_at', { ascending: false });

    if (filter?.categoryId) {
      query = query.eq('category_id', filter.categoryId);
    }

    if (filter?.search) {
      const cleaned = sanitizeSearchQuery(filter.search);
      if (cleaned) {
        query = query.or(`title.ilike.%${cleaned}%,description.ilike.%${cleaned}%`);
      }
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching series list:', error.message);
      return { data: [], error: 'সিরিজ তালিকা লোড করা সম্ভব হয়নি।' };
    }

    return { data: (data as Series[]) || [], error: null };
  } catch (err) {
    console.error('Unexpected error fetching series list:', err);
    return { data: [], error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

/**
 * Fetches a single series by its unique ID.
 * Strictly verifies published = true.
 */
export async function fetchSeriesById(id: string): Promise<ServiceResult<Series>> {
  try {
    const { data, error } = await supabase
      .from('series')
      .select('*, category:category_id(*)')
      .eq('id', id)
      .eq('published', true)
      .maybeSingle();

    if (error) {
      console.error('Error fetching series by ID:', error.message);
      return { data: null, error: 'সিরিজের তথ্য লোড করা যায়নি।' };
    }

    if (!data) {
      return { data: null, error: 'সিরিজটি খুঁজে পাওয়া যায়নি অথবা এটি অপ্রকাশিত।' };
    }

    return { data: data as Series, error: null };
  } catch (err) {
    console.error('Unexpected error fetching series by ID:', err);
    return { data: null, error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

export interface FetchSeriesEpisodesOptions {
  skipSeriesVerification?: boolean;
}

/**
 * Fetches published episodes belonging to a specific published series.
 * Episodes are ordered by episode_number ascending, then created_at.
 * When skipSeriesVerification is passed (e.g. caller already verified parent series),
 * the redundant series query is skipped to eliminate sequential waterfalls.
 */
export async function fetchSeriesEpisodes(
  seriesId: string,
  options?: FetchSeriesEpisodesOptions
): Promise<ServiceResult<Episode[]>> {
  try {
    // Both episode and series must be published.
    // Verify series exists and is published unless caller already performed verification:
    if (!options?.skipSeriesVerification) {
      const { data: seriesData, error: sErr } = await supabase
        .from('series')
        .select('id, published')
        .eq('id', seriesId)
        .eq('published', true)
        .maybeSingle();

      if (sErr || !seriesData) {
        return { data: [], error: 'সিরিজটি অপ্রকাশিত বা অস্তিত্বহীন।' };
      }
    }

    const { data, error } = await supabase
      .from('episodes')
      .select('*')
      .eq('series_id', seriesId)
      .eq('published', true)
      .order('episode_number', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Error fetching series episodes:', error.message);
      return { data: [], error: 'পর্ব তালিকা লোড করা সম্ভব হয়নি।' };
    }

    return { data: (data as Episode[]) || [], error: null };
  } catch (err) {
    console.error('Unexpected error fetching series episodes:', err);
    return { data: [], error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

/**
 * Fetches an episode by ID and verifies that:
 * 1. The episode has published = true.
 * 2. The parent series exists and has published = true.
 */
export async function fetchEpisodeById(id: string): Promise<ServiceResult<Episode>> {
  try {
    const { data, error } = await supabase
      .from('episodes')
      .select('*, series:series_id(*, category:category_id(*))')
      .eq('id', id)
      .eq('published', true)
      .maybeSingle();

    if (error) {
      console.error('Error fetching episode by ID:', error.message);
      return { data: null, error: 'পর্বের বিবরণ লোড করা যায়নি।' };
    }

    if (!data) {
      return { data: null, error: 'অনুরোধকৃত পর্বটি খুঁজে পাওয়া যায়নি অথবা এটি অপ্রকাশিত।' };
    }

    const episode = data as unknown as Episode;

    // Strict security check: Ensure parent series is published
    if (!episode.series || episode.series.published !== true) {
      return { data: null, error: 'এই পর্বের মূল সিরিজটি বর্তমানে অপ্রকাশিত।' };
    }

    return { data: episode, error: null };
  } catch (err) {
    console.error('Unexpected error fetching episode by ID:', err);
    return { data: null, error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

export interface SearchResults {
  series: Series[];
  episodes: Episode[];
}

/**
 * Real-time content search across published series and episodes.
 * Ensures episodes returned belong to published series only.
 */
export async function searchPublishedContent(searchQuery: string): Promise<ServiceResult<SearchResults>> {
  const query = sanitizeSearchQuery(searchQuery);
  if (!query) {
    return { data: { series: [], episodes: [] }, error: null };
  }

  // Match both spellings of য়/ড়/ঢ় (see lib/bnText.ts) so older rows are still found.
  const variants = Array.from(new Set([query, precomposeBn(query)]));
  const textFilter = variants
    .flatMap((v) => [`title.ilike.%${v}%`, `description.ilike.%${v}%`])
    .join(',');

  try {
    // Categories whose name matches (e.g. "সালাত" → every series in "সালাত ও দোয়া")
    const { data: allCategories } = await fetchCategories();
    const q = query.toLowerCase();
    const matchedCategoryIds = (allCategories || [])
      .filter((c) => normalizeBn(c.name || '').toLowerCase().includes(q))
      .map((c) => c.id);

    // 1. Search published series by title/description, plus series in matching categories
    const [byText, byCategory] = await Promise.all([
      supabase
        .from('series')
        .select('*, category:category_id(*)')
        .eq('published', true)
        .or(textFilter)
        .limit(20),
      matchedCategoryIds.length
        ? supabase
            .from('series')
            .select('*, category:category_id(*)')
            .eq('published', true)
            .in('category_id', matchedCategoryIds)
            .limit(20)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const sErr = byText.error || byCategory.error;
    const seen = new Set<string>();
    const seriesData = [...((byText.data as Series[]) || []), ...((byCategory.data as Series[]) || [])].filter(
      (s) => (seen.has(s.id) ? false : (seen.add(s.id), true))
    );

    // 2. Search published episodes with series
    const { data: epData, error: epErr } = await supabase
      .from('episodes')
      .select('*, series:series_id(*)')
      .eq('published', true)
      .or(textFilter)
      .limit(20);

    if (sErr || epErr) {
      console.error('Search error:', sErr?.message || epErr?.message);
      return {
        data: { series: [], episodes: [] },
        error: 'অনুসন্ধান প্রক্রিয়ায় ত্রুটি দেখা দিয়েছে।',
      };
    }

    // Filter episodes to ensure series is published
    const validEpisodes = ((epData as unknown as Episode[]) || []).filter(
      (ep) => ep.series && ep.series.published === true
    );

    return {
      data: {
        series: seriesData,
        episodes: validEpisodes,
      },
      error: null,
    };
  } catch (err) {
    console.error('Unexpected search error:', err);
    return {
      data: { series: [], episodes: [] },
      error: 'অনুসন্ধানের সময় নেটওয়ার্ক সংযোগ ব্যর্থ হয়েছে।',
    };
  }
}

/**
 * Fetches episodes by an array of IDs (used for Favorites).
 * Filters out any that are not published or whose series is not published.
 */
export async function fetchEpisodesByIds(ids: string[]): Promise<ServiceResult<Episode[]>> {
  if (!ids || ids.length === 0) {
    return { data: [], error: null };
  }

  try {
    const { data, error } = await supabase
      .from('episodes')
      .select('*, series:series_id(*)')
      .in('id', ids)
      .eq('published', true);

    if (error) {
      console.error('Error fetching episodes by IDs:', error.message);
      return { data: [], error: 'সংরক্ষিত পর্বসমূহ লোড করা সম্ভব হয়নি।' };
    }

    const validEpisodes = ((data as unknown as Episode[]) || []).filter(
      (ep) => ep.series && ep.series.published === true
    );

    return { data: validEpisodes, error: null };
  } catch (err) {
    console.error('Unexpected error fetching episodes by IDs:', err);
    return { data: [], error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

/* ------------------------------------------------------------------ */
/* Library shelves (home + browse): categories grouped with series     */
/* ------------------------------------------------------------------ */

export interface ShelfSeries extends Series {
  episodeCount: number;
  totalMinutes: number;
}

export interface LibraryShelf {
  category: Category;
  series: ShelfSeries[];
  episodeCount: number;
}

/**
 * Fixed display order of category shelves. Unknown non-empty categories are
 * appended after these, newest first.
 */
export const CATEGORY_ORDER: string[] = [
  '325d5195-b74c-412e-85ee-0a35e85c1b81', // আত্মশুদ্ধি ও পরিবর্তন
  'e0076898-3c78-450f-a12e-921891832c13', // রিমাইন্ডার
  '23ce13d5-9fe6-4337-9b08-d3a5cbe36d24', // সালাত ও দোয়া
  'a9351db3-72ae-4f9c-86bd-39aefb68d8ba', // মৃত্যু ও পরকাল
  '11b21c65-cd9c-41e9-a5b7-eba450309998', // রামাদান
];

let cachedLibrary: { data: LibraryShelf[]; timestamp: number } | null = null;

/**
 * Loads all published series with their published episode durations in one
 * request, plus categories (cached), and groups them into ordered shelves.
 * Empty categories are left out.
 */
export async function fetchLibraryShelves(): Promise<ServiceResult<LibraryShelf[]>> {
  if (cachedLibrary && Date.now() - cachedLibrary.timestamp < 2 * 60 * 1000) {
    return { data: cachedLibrary.data, error: null };
  }
  try {
    const [catRes, seriesRes] = await Promise.all([
      fetchCategories(),
      supabase
        .from('series')
        .select('*, episodes(duration, published)')
        .eq('published', true)
        .order('created_at', { ascending: false }),
    ]);

    if (seriesRes.error) {
      console.error('Error fetching library:', seriesRes.error.message);
      return { data: [], error: 'সিরিজ তালিকা লোড করা সম্ভব হয়নি।' };
    }

    const categories = catRes.data || [];
    const byCategory = new Map<string, ShelfSeries[]>();
    type Row = Series & { episodes?: { duration: number | null; published: boolean | null }[] | null };

    for (const row of (seriesRes.data as unknown as Row[]) || []) {
      const eps = (row.episodes || []).filter((e) => e.published);
      const seconds = eps.reduce((sum, e) => sum + (Number(e.duration) || 0), 0);
      const { episodes: _omit, ...rest } = row;
      void _omit;
      const item: ShelfSeries = {
        ...(rest as Series),
        episodeCount: eps.length,
        totalMinutes: Math.round(seconds / 60),
      };
      const key = String(row.category_id || '');
      if (!byCategory.has(key)) byCategory.set(key, []);
      byCategory.get(key)!.push(item);
    }

    const shelves: LibraryShelf[] = [];
    for (const cat of categories) {
      const list = byCategory.get(cat.id);
      if (!list || list.length === 0) continue;
      for (const s of list) s.category = cat;
      shelves.push({
        category: cat,
        series: list,
        episodeCount: list.reduce((n, s) => n + s.episodeCount, 0),
      });
    }

    const rank = (id: string) => {
      const i = CATEGORY_ORDER.indexOf(id);
      return i === -1 ? CATEGORY_ORDER.length : i;
    };
    shelves.sort((a, b) => rank(a.category.id) - rank(b.category.id));

    cachedLibrary = { data: shelves, timestamp: Date.now() };
    return { data: shelves, error: catRes.error };
  } catch (err) {
    console.error('Unexpected error fetching library:', err);
    return { data: cachedLibrary ? cachedLibrary.data : [], error: 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে।' };
  }
}

/** Western digits → Bengali digits. */
export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
}
