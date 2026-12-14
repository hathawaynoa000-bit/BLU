'use strict';

/* =========================================================
   config.js: the few things you might want to change by hand.

   SITE_CREDIT is the separate watermark line under the home
   page footer. It stands on its own, apart from the sentence
   above it, so it can hold your name or handle.

   SUPABASE_URL / SUPABASE_ANON_KEY switch the app from
   "photos inside the link" to "photos in storage, short link".
   Leave both empty and the app keeps working exactly as before.
   The anon key is meant to be public: it is sent to the
   browser anyway. Never put the service_role key here.
   ========================================================= */

const SITE_CREDIT = 'made by pisaang';

const SUPABASE_URL = 'https://ftxgbhzgiffsrnugetvp.supabase.co';        // e.g. https://abcdefghijkl.supabase.co
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ0eGdiaHpnaWZmc3JudWdldHZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxNzgwNjUsImV4cCI6MjExMjc1NDA2NX0.ltwusN8BOcYwcNN0LCvg8fq2AFcSTwdUfZQugO88PmE';   // Project Settings -> API -> anon / publishable key
const SUPABASE_BUCKET = 'strip-photos';
