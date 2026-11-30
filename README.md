# Kyle

Personal life dashboard PWA: Today (calendar + tasks + classes + training), 70.3 training plan with logging, tasks/projects, uni (timetable, assignments, exams, grades), habits with streaks, weekly review.

- Frontend: Vite + React + TypeScript, `vite-plugin-pwa`. Hosted on Cloudflare Pages (build `npm run build`, output `dist`).
- Backend: Supabase project `kyle-life`. One `items` table (`kind` + `jsonb data`, RLS per user). Edge function `ical` (in `supabase/functions/ical`) proxies iCal feeds (Google Calendar secret address, uni timetable).
- Training plan is generated in `src/plan.ts` from settings (race date, plan start, weekly hours, rest day).

```
npm install
npm run dev
```
