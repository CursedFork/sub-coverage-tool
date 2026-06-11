# Sub Coverage Builder

A free, no-account web tool that helps school admins build substitute coverage charts in minutes instead of scrambling every morning.

**How it works**

1. **School schedule** — upload a CSV of your school's typical day (a downloadable template shows the format, and a built-in sample K-5 schedule lets you try the tool immediately). Each row is one block: `Type, Group, Block, Start, End` — e.g. `Grade, Grade 1, ELA Small Groups, 9:35, 10:35`. Use `Type` values like `Grade`, `Related Arts`, and `Duty` to control how the dropdowns are grouped.
2. **Coverage staff** — add each person covering today (subs, paras, specialists). Build their day from a dropdown organized by grade / related arts / lunch & recess duties; picking a block fills in its times automatically, and you can adjust the start/end freely. Breaks have preset lengths (15-60 min) that auto-fill the end time. Overlapping blocks are flagged.
3. **Coverage chart** — a color-coded, 5-minute-resolution chart with one column per person. Print it (print styles hide everything else) or download it as a CSV grid.

Everything is saved in the browser's local storage — no accounts, no server, nothing leaves the machine.

## Development

```bash
npm install
npm run dev      # local dev server
npm run build    # production build in dist/
```

Built with [Vite](https://vite.dev) + [React](https://react.dev), CSV handling via [PapaParse](https://www.papaparse.com/).

## Deploying to Vercel

1. Push this repo to GitHub.
2. In [Vercel](https://vercel.com), click **Add New → Project** and import the repo.
3. Vercel auto-detects Vite — accept the defaults (build command `npm run build`, output `dist`) and click **Deploy**.

Every push to `main` redeploys automatically.
