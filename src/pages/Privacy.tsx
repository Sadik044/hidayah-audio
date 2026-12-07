import React from 'react';
import { usePageMeta } from '../hooks/usePageMeta';
import { Link } from 'react-router-dom';

const FACEBOOK_URL = 'https://www.facebook.com/profile.php?id=61596565807286';

export const Privacy: React.FC = () => {
  usePageMeta('গোপনীয়তা নীতি', 'হিদায়াহ অডিও কোনো ব্যক্তিগত তথ্য সংগ্রহ করে না। পছন্দের তালিকা শুধু আপনার ব্রাউজারে থাকে।');

  const h2 = 'text-lg font-semibold text-[#171A18] dark:text-[#F3F4EF]';

  return (
    <article className="max-w-2xl mx-auto space-y-8 text-[15px] leading-8 text-[#2A2E2B] dark:text-[#D9DDD6]">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171A18] dark:text-[#F3F4EF]">
          গোপনীয়তা নীতি
        </h1>
        <p className="text-sm text-[#777C77] dark:text-[#A4ADA6] mt-1">সর্বশেষ হালনাগাদ: ৭ ডিসেম্বর ২০২৬</p>
      </header>

      <section className="space-y-3">
        <h2 className={h2}>সংক্ষেপে</h2>
        <p>
          হিদায়াহ অডিও শুনতে কোনো অ্যাকাউন্ট লাগে না। আমরা আপনার নাম, ইমেইল বা ফোন নম্বর চাই না,
          সংগ্রহও করি না।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>আপনার ডিভাইসে যা থাকে</h2>
        <p>
          আপনার পছন্দের অডিও, সম্প্রতি শোনা অডিওর তালিকা এবং ডার্ক/লাইট থিম শুধু আপনার নিজের
          ব্রাউজারে (localStorage) সংরক্ষিত থাকে। এগুলো আমাদের সার্ভারে পাঠানো হয় না। ব্রাউজারের
          ডেটা মুছে দিলে এগুলোও মুছে যাবে।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>অডিও চালানোর সময়</h2>
        <p>
          প্রতিটি অডিও চালানোর সময় একটি স্বল্পমেয়াদি নিরাপদ লিংক তৈরি হয়। অপব্যবহার ঠেকাতে
          এই সময় আপনার IP ঠিকানা অল্প সময়ের জন্য মেমোরিতে রাখা হয়, কতবার অনুরোধ এল তা গোনার জন্য।
          এটি কোনো ডেটাবেসে সংরক্ষণ করা হয় না এবং কিছুক্ষণ পর নিজে থেকেই মুছে যায়।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>ভিজিট ও শোনার হিসাব</h2>
        <p>
          কতবার সাইটটি দেখা হলো এবং কোন অডিও কতবার চালানো হলো, শুধু এই বেনামি সংখ্যাটুকু Cloudflare-এর
          মাধ্যমে রাখা হয়। এতে আপনার নাম, ব্যক্তিগত তথ্য বা IP ঠিকানা সংরক্ষণ করা হয় না, কোনো কুকিও ব্যবহার হয় না।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>যেসব সেবা ব্যবহার করা হয়</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Vercel — ওয়েবসাইটটি এখান থেকে চলে।</li>
          <li>Cloudflare — অডিও ও ছবি এখান থেকে আসে; ভিজিট ও শোনার বেনামি হিসাবও এখানে থাকে।</li>
          <li>Supabase — সিরিজ ও পর্বের তথ্য এখানে রাখা আছে।</li>
          <li>Google Fonts — বাংলা ও আরবি লেখার ফন্ট এখান থেকে লোড হয়।</li>
        </ul>
        <p>
          যেকোনো ওয়েবসাইটের মতো এই সেবাগুলো নিজেদের নিয়মে সাধারণ কারিগরি লগ (যেমন IP ঠিকানা,
          ব্রাউজারের ধরন) রাখতে পারে। আমরা কোনো বিজ্ঞাপন বা ট্র্যাকিং কুকি ব্যবহার করি না।
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>শিশুদের গোপনীয়তা</h2>
        <p>আমরা কারও কাছ থেকেই ব্যক্তিগত তথ্য নিই না, শিশুদের কাছ থেকেও না।</p>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>যোগাযোগ</h2>
        <p>
          এই নীতি নিয়ে কোনো প্রশ্ন থাকলে আমাদের{' '}
          <a
            href={FACEBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-800 dark:text-emerald-300 underline underline-offset-4"
          >
            ফেসবুক পেজে
          </a>{' '}
          জানান। আরও জানতে দেখুন{' '}
          <Link to="/about" className="underline underline-offset-4">
            আমাদের সম্পর্কে
          </Link>
          ।
        </p>
      </section>
    </article>
  );
};
