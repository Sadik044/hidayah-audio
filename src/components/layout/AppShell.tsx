import React, { useState, Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { MobileNav } from './MobileNav';
import { Footer } from './Footer';
import { MiniPlayer } from '../player/MiniPlayer';
import { FullPlayer } from '../player/FullPlayer';
import { useAudioPlayer } from '../../context/AudioPlayerContext';

const PageLoader: React.FC = () => (
  <div className="py-24 text-center text-xs text-[#777C77] dark:text-[#A4ADA6] animate-pulse">
    লোড হচ্ছে...
  </div>
);

// Keep the canonical tag in step with client-side navigation. The Worker
// sets it server-side for the first load; without this, moving between
// routes inside the SPA would leave the previous page's canonical behind.
// Only public, indexable routes get one (same set as the sitemap).
const CANONICAL_PATHS = new Set(['/', '/browse', '/about', '/privacy']);

function canonicalFor(pathname: string): string | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (CANONICAL_PATHS.has(clean)) return 'https://audio.hidayah-book.com' + clean;
  const m = clean.match(/^\/(series|episodes|episode)\/([^/]+)$/);
  if (m) {
    const kind = m[1] === 'series' ? 'series' : 'episodes';
    return 'https://audio.hidayah-book.com/' + kind + '/' + m[2];
  }
  return null;
}

export const AppShell: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { isFullPlayerOpen } = useAudioPlayer();
  const { pathname } = useLocation();

  useEffect(() => {
    const url = canonicalFor(pathname);
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (url) {
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = url;
      const og = document.head.querySelector<HTMLMetaElement>('meta[property="og:url"]');
      if (og) og.content = url;
    } else if (link) {
      link.remove();
    }
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] dark:bg-[#101713] text-[#171A18] dark:text-[#F3F4EF] transition-colors overflow-x-hidden">
      <Header onToggleSidebar={() => setSidebarOpen(true)} />

      <div className="flex-1 flex w-full max-w-page mx-auto px-4 sm:px-8 lg:px-12 gap-6 sm:gap-8 lg:gap-10">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="flex-1 flex flex-col min-w-0 py-6 sm:py-8 pb-36 md:pb-28">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <Footer />
      <MiniPlayer />
      {isFullPlayerOpen && <FullPlayer />}
      <MobileNav />
    </div>
  );
};
