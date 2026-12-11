import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { fetchListeningStats } from '../../services/adminService';
import type { ListeningStats as Stats, StatsPeriod, SeriesWithCount } from '../../services/adminService';
import type { Episode } from '../../types/database.types';
import { toBengaliNumber } from '../../lib/utils';

interface ListeningStatsProps {
  seriesList: SeriesWithCount[];
  episodes: Episode[];
}

const PERIODS: { value: StatsPeriod; label: string; note: string }[] = [
  { value: '1', label: 'আজ', note: 'আজ' },
  { value: '7', label: '৭ দিন', note: 'গত ৭ দিন' },
  { value: '30', label: '৩০ দিন', note: 'গত ৩০ দিন' },
  { value: 'all', label: 'শুরু থেকে', note: 'শুরু থেকে' },
];

const BN_MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const dayLabel = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${toBengaliNumber(d)} ${BN_MONTHS[(m || 1) - 1]}`;
};
const todayDhaka = () => new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);

const box = 'bg-white dark:bg-[#121A15] border border-sand-200/80 dark:border-emerald-900/40 rounded-2xl';
const muted = 'text-stone-500 dark:text-stone-400';

export const ListeningStats: React.FC<ListeningStatsProps> = ({ seriesList, episodes }) => {
  const [period, setPeriod] = useState<StatsPeriod>('7');
  const [seriesId, setSeriesId] = useState('');
  const [main, setMain] = useState<Stats | null>(null);
  const [totals, setTotals] = useState<{ d1: number; d7: number; d30: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const sid = seriesId || undefined;
    const [r1, r7, r30, rAll] = await Promise.all([
      fetchListeningStats('1', sid),
      fetchListeningStats('7', sid),
      fetchListeningStats('30', sid),
      period === 'all' ? fetchListeningStats('all', sid) : Promise.resolve(null),
    ]);
    const err = r1.error || r7.error || r30.error || rAll?.error || null;
    if (err) {
      setError(err);
      setLoading(false);
      return;
    }
    setTotals({ d1: r1.data!.total, d7: r7.data!.total, d30: r30.data!.total });
    setMain(({ '1': r1, '7': r7, '30': r30, all: rAll } as const)[period]!.data);
    setLoading(false);
  }, [period, seriesId]);

  useEffect(() => {
    load();
  }, [load]);

  // Published content only (what listeners can see)
  const publishedSeries = useMemo(() => seriesList.filter((s) => s.published), [seriesList]);
  const publishedEpisodes = useMemo(
    () => episodes.filter((e) => e.published && (e.series ? e.series.published : true)),
    [episodes]
  );
  const seriesTitle = useMemo(() => new Map(seriesList.map((s) => [s.id, s.title])), [seriesList]);
  const episodeById = useMemo(() => new Map(episodes.map((e) => [e.id, e])), [episodes]);
  const epTotalBySeries = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of publishedEpisodes) m.set(e.series_id, (m.get(e.series_id) || 0) + 1);
    return m;
  }, [publishedEpisodes]);

  const scopeEpisodes = seriesId ? publishedEpisodes.filter((e) => e.series_id === seriesId).length : publishedEpisodes.length;
  const playedEpisodes = main ? main.episodes.filter((e) => e.plays > 0).length : 0;

  const seriesRows = useMemo(() => {
    if (!main) return [];
    const plays = new Map<string, number>();
    const played = new Map<string, number>();
    for (const e of main.episodes) {
      plays.set(e.series_id, (plays.get(e.series_id) || 0) + e.plays);
      if (e.plays > 0) played.set(e.series_id, (played.get(e.series_id) || 0) + 1);
    }
    const ids = new Set<string>(seriesId ? [seriesId] : publishedSeries.map((s) => s.id));
    for (const id of plays.keys()) if (!seriesId || id === seriesId) ids.add(id);
    const total = main.total || 1;
    return [...ids]
      .map((id) => ({
        id,
        title: seriesTitle.get(id) || 'অজানা সিরিজ',
        plays: plays.get(id) || 0,
        played: played.get(id) || 0,
        eps: epTotalBySeries.get(id) || 0,
        share: ((plays.get(id) || 0) / total) * 100,
      }))
      .sort((a, b) => b.plays - a.plays || a.title.localeCompare(b.title, 'bn'));
  }, [main, seriesId, publishedSeries, seriesTitle, epTotalBySeries]);

  const top = useMemo(() => (main ? main.episodes.filter((e) => e.plays > 0).slice(0, 10) : []), [main]);
  const daily = main?.daily || [];
  const maxDay = Math.max(1, ...daily.map((d) => d.plays));
  const today = todayDhaka();
  const periodNote = PERIODS.find((p) => p.value === period)!.note;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className={`flex overflow-hidden rounded-xl ${box}`}>
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setPeriod(p.value)}
              className={`px-3 py-2 text-xs transition-colors ${
                period === p.value
                  ? 'bg-sand-200/70 dark:bg-emerald-900/50 font-semibold text-stone-900 dark:text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <select
          value={seriesId}
          onChange={(e) => setSeriesId(e.target.value)}
          className={`flex-1 min-w-[160px] px-3 py-2 text-xs rounded-xl text-stone-900 dark:text-stone-100 ${box}`}
        >
          <option value="">সব সিরিজ</option>
          {publishedSeries.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className={`p-2 rounded-xl ${box} text-stone-600 dark:text-stone-300`}
          aria-label="রিফ্রেশ"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl text-xs bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { k: 'আজ', v: totals?.d1 },
          { k: 'গত ৭ দিন', v: totals?.d7 },
          { k: 'গত ৩০ দিন', v: totals?.d30 },
        ].map((c) => (
          <div key={c.k} className={`${box} p-4`}>
            <div className={`text-xs ${muted}`}>{c.k}</div>
            <div className="text-2xl font-bold mt-1 text-stone-900 dark:text-white">
              {c.v === undefined ? '—' : toBengaliNumber(c.v)}
            </div>
          </div>
        ))}
        <div className={`${box} p-4`}>
          <div className={`text-xs ${muted}`}>শোনা হয়েছে এমন পর্ব</div>
          <div className="text-2xl font-bold mt-1 text-stone-900 dark:text-white">
            {main ? toBengaliNumber(playedEpisodes) : '—'}
            <span className={`text-xs font-medium ${muted}`}> / {toBengaliNumber(scopeEpisodes)}</span>
          </div>
        </div>
      </div>

      {/* Daily chart */}
      <div className={`${box} p-4`}>
        <h3 className="text-sm font-semibold text-stone-900 dark:text-white">দিনভিত্তিক শোনা</h3>
        <p className={`text-xs ${muted} mb-3`}>৭ ডিসেম্বর সকাল থেকে গোনা শুরু · আজকের দিন এখনো চলছে</p>
        {daily.length === 0 ? (
          <p className={`text-xs ${muted} py-8 text-center`}>{loading ? 'লোড হচ্ছে…' : 'এই সময়ে কোনো শোনা নেই।'}</p>
        ) : (
          <div className="flex items-end gap-2 h-44 overflow-x-auto">
            {daily.map((d) => (
              <div key={d.day} className="flex-1 min-w-[28px] flex flex-col items-center justify-end gap-1 h-full">
                <span className="text-[11px] font-semibold text-stone-800 dark:text-stone-100">{toBengaliNumber(d.plays)}</span>
                <div
                  className={`w-full max-w-[44px] rounded-t-lg rounded-b-sm bg-emerald-700 ${d.day === today ? 'opacity-40' : 'opacity-90'}`}
                  style={{ height: `${Math.max(3, (d.plays / maxDay) * 120)}px` }}
                />
                <span className={`text-[10px] ${muted} whitespace-nowrap`}>{dayLabel(d.day)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Series table */}
        <div className={`${box} p-4`}>
          <h3 className="text-sm font-semibold text-stone-900 dark:text-white">সিরিজভিত্তিক</h3>
          <p className={`text-xs ${muted} mb-3`}>কোন সিরিজ কতবার চালানো হয়েছে · শোনা পর্ব / মোট পর্ব · {periodNote}</p>
          <table className="w-full border-collapse">
            <thead>
              <tr className={`text-[11px] ${muted} border-b border-sand-200/80 dark:border-emerald-900/40`}>
                <th className="text-left font-medium py-1.5 px-1">সিরিজ</th>
                <th className="text-right font-medium py-1.5 px-1">শোনা</th>
                <th className="text-right font-medium py-1.5 px-1">পর্ব</th>
                <th className="w-16" />
              </tr>
            </thead>
            <tbody>
              {seriesRows.map((r) => (
                <tr key={r.id} className="border-b border-sand-100 dark:border-emerald-950/60 text-[13px]">
                  <td className="py-2 px-1 text-stone-800 dark:text-stone-100">{r.title}</td>
                  <td className="py-2 px-1 text-right font-semibold text-stone-900 dark:text-white">{toBengaliNumber(r.plays)}</td>
                  <td className={`py-2 px-1 text-right whitespace-nowrap ${muted}`}>
                    {toBengaliNumber(r.played)}/{toBengaliNumber(r.eps)}
                  </td>
                  <td className="py-2 pl-2 w-16">
                    <div className="h-1.5 rounded-full bg-sand-100 dark:bg-emerald-950 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${r.share}%` }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Top episodes */}
        <div className={`${box} p-4`}>
          <h3 className="text-sm font-semibold text-stone-900 dark:text-white">সবচেয়ে বেশি শোনা ১০টি পর্ব</h3>
          <p className={`text-xs ${muted} mb-3`}>{periodNote}</p>
          {top.length === 0 ? (
            <p className={`text-xs ${muted} py-6 text-center`}>{loading ? 'লোড হচ্ছে…' : 'এই সময়ে কোনো শোনা নেই।'}</p>
          ) : (
            <table className="w-full border-collapse">
              <tbody>
                {top.map((t, i) => {
                  const ep = episodeById.get(t.episode_id);
                  return (
                    <tr key={t.episode_id} className="border-b border-sand-100 dark:border-emerald-950/60 align-middle">
                      <td className={`py-2 px-1 w-6 text-xs ${muted}`}>{toBengaliNumber(i + 1)}</td>
                      <td className="py-2 px-1 text-[13px] text-stone-800 dark:text-stone-100">
                        {ep?.title || 'মুছে ফেলা পর্ব'}
                        <div className={`text-[11px] ${muted}`}>
                          {seriesTitle.get(t.series_id) || 'অজানা সিরিজ'}
                          {ep?.episode_number ? ` · পর্ব ${toBengaliNumber(ep.episode_number)}` : ''}
                        </div>
                      </td>
                      <td className="py-2 px-1 text-right font-semibold text-[13px] text-stone-900 dark:text-white">
                        {toBengaliNumber(t.plays)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <p className={`text-[11px] leading-relaxed ${muted}`}>
        একবার চালানো = একবার শোনা। একই ভিজিটে আবার চালালে আলাদা গোনা হয় না। অ্যাডমিনের প্রিভিউ গোনা হয় না। কারো নাম, ইমেইল বা আইপি রাখা হয় না। হিসাব প্রতি ৫ মিনিটে হালনাগাদ হয়।
      </p>
    </div>
  );
};
