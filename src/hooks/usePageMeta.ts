import { useEffect } from 'react';

const SITE_NAME = 'হিদায়াহ অডিও';
const DEFAULT_DESCRIPTION =
  'সহীহ সুন্নাহর আলোকে নির্বাচিত বাংলা ইসলামি অডিও — রিমাইন্ডার, দোয়া, সালাত, রামাদান ও পরকাল বিষয়ে ধারাবাহিক সিরিজ। বিনামূল্যে, লগইন ছাড়াই শুনুন।';

function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

function clip(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/**
 * Sets the browser tab title and description for the current page.
 * Pass `null` title while data is loading to keep the previous title.
 */
export function usePageMeta(title: string | null | undefined, description?: string | null) {
  useEffect(() => {
    if (title === null || title === undefined) return;
    const fullTitle = title ? `${title} — ${SITE_NAME}` : `${SITE_NAME} — Hidayah Audio`;
    const desc = clip(description || DEFAULT_DESCRIPTION);
    document.title = fullTitle;
    setMeta('name', 'description', desc);
    setMeta('property', 'og:title', fullTitle);
    setMeta('property', 'og:description', desc);
    setMeta('property', 'og:url', window.location.origin + window.location.pathname);
    setMeta('name', 'twitter:title', fullTitle);
    setMeta('name', 'twitter:description', desc);
  }, [title, description]);
}
