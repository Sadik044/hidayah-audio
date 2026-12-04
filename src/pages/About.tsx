import React from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import { Link } from 'react-router-dom';

const FACEBOOK_URL = 'https://www.facebook.com/profile.php?id=61596565807286';

export const About: React.FC = () => {
  usePageMeta('আমাদের সম্পর্কে', 'হিদায়াহ অডিও কী, অডিওগুলো কোথা থেকে আসে এবং কীভাবে যোগাযোগ করবেন।');

  return (
    <article className="max-w-2xl mx-auto space-y-8 text-[15px] leading-8 text-[#2A2E2B] dark:text-[#D9DDD6]">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171A18] dark:text-[#F3F4EF]">
          আমাদের সম্পর্কে
        </h1>
        <p className="text-sm text-[#777C77] dark:text-[#A4ADA6] mt-1">
          হিদায়াহ অডিও কী, কেন এবং কীভাবে
        </p>
      </header>

      <section className="space-y-3">
        <p>
          হিদায়াহ অডিও একটি বাংলা ইসলামি অডিও লাইব্রেরি। এখানে রিমাইন্ডার, দোয়া, সালাত, রামাদান,
          মৃত্যু ও পরকাল বিষয়ে ছোট ছোট ধারাবাহিক অডিও সিরিজ আকারে সাজানো আছে, যাতে ব্যস্ত দিনের
          মাঝেও কয়েক মিনিট সময় বের করে শোনা যায়।
        </p>
        <p>
          সব অডিও বিনামূল্যে শোনা যায়। শুনতে কোনো অ্যাকাউন্ট বা লগইন লাগে না।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#171A18] dark:text-[#F3F4EF]">অডিওগুলো কোথা থেকে আসে</h2>
        <p>
          এখানকার অডিওগুলো সংগৃহীত। সহীহ সুন্নাহর আলোকে যাচাই করে বেছে নেওয়া আলোচনাগুলো সিরিজ আকারে
          সাজানো হয়েছে। কোনো অডিওর মূল বক্তা বা স্বত্বাধিকারী যদি চান অডিওটি সরিয়ে নেওয়া হোক বা
          তাঁর নাম যোগ করা হোক, নিচের যোগাযোগ মাধ্যমে জানালে দ্রুত ব্যবস্থা নেওয়া হবে।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#171A18] dark:text-[#F3F4EF]">কোনো ভুল চোখে পড়লে</h2>
        <p>
          কোনো অডিওতে তথ্যগত ভুল, ভুল নাম বা শুনতে সমস্যা হলে আমাদের জানান। আমরা সংশোধন করে নেব,
          ইনশাআল্লাহ।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#171A18] dark:text-[#F3F4EF]">যোগাযোগ</h2>
        <p>
          ফেসবুক পেজ:{' '}
          <a
            href={FACEBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-800 dark:text-emerald-300 underline underline-offset-4"
          >
            হিদায়াহ অডিও
          </a>
        </p>
        <p className="text-sm text-[#777C77] dark:text-[#A4ADA6]">
          আপনার তথ্য কীভাবে রাখা হয় জানতে দেখুন{' '}
          <Link to="/privacy" className="underline underline-offset-4">
            গোপনীয়তা নীতি
          </Link>
          ।
        </p>
      </section>
    </article>
  );
};
