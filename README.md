# StudySnap AI

StudySnap AI turns messy high school class notes or photos of handwritten/textbook pages into a structured, exam-ready study kit powered by **Gemini** (`@google/genai`).

No login, no database, and zero setup beyond a single API key.

## What It Generates

1. **Cornell Summary Sheet** — 3 to 5 concise takeaways you can star/pin for review, plus a searchable key terms glossary.
2. **Stacked 3D Flip Flashcards** — Physical deck feel with flip animation (`Click` or `Space`), `Prev` / `Next` or arrow keys, shuffle, mastery bar, and known-card tracking.
3. **Scored 5-Question Quiz** — 5-segment live progress tracker, keyboard shortcuts (`1`–`4`, `Enter`), instant right/wrong feedback with explanations, and an animated circular mastery ring review screen.
4. **3-Step Focus Plan** — Connected vertical timeline with built-in countdown Focus Timers (`Start` / `Pause` / `Reset`) for every step.

Highlights:
- **4 Studio Themes**: Defaults to **Warm Paper** and switches seamlessly between **Warm Paper**, **Studio**, **Obsidian**, and **Matcha** with smooth View Transition morphing.
- **Gemini 4 Helium Thinking Tiers**: Choose **Low**, **Medium**, or **High** reasoning depth (mapped to `medium`, `high`, and `xhigh` on `gemini-helium`).
- **Real-Time Progress Streaming**: Server-Sent Events (SSE) stream actual generation stages, live item counts, elapsed time, and a Cancel button while your study kit builds.
- **Capped Live Search with Smart Fallback**: Optional Google Search grounding is strictly capped at **at most 1 query** per kit, with zero sub-agents, zero `429` retry loops, and one server-side `GEMINI_API_KEY`. If Search hits your key's quota limit, it transparently falls back to building directly from your notes with Gemini 4 Helium and shows a clear notice.
- **Study Depth Modes**: Toggle between **Balanced**, **Exam Prep**, and **Simple** to tune Gemini's depth and quiz difficulty.
- **PDF, .txt & Photo Upload**: Drop, browse, or paste a **PDF** (up to 10 MB, read natively by Gemini), a **`.txt` file** (loaded straight into the editor with BOM handling), or a **photo** of handwritten notes/textbook pages (PNG, JPG, WebP up to 4 MB).
- **Saved Kits & Markdown Export**: Recent study kits stay saved in your browser (`localStorage`), and any kit downloads cleanly as `.md`.

## Tech Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS v4**
- **Google GenAI SDK** (`@google/genai`) with structured JSON output via server-side API route
- **Lucide React** icons & **Motion** transitions

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure your Gemini API key**

   Copy `.env.example` to `.env.local` and paste your key from [Google AI Studio](https://aistudio.google.com/apikey):

   ```bash
   cp .env.example .env.local
   ```

   Edit `.env.local`:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

   > `.env.local` is listed in `.gitignore`, so your key stays private and is never committed to GitHub. It is read exclusively on the server inside `app/api/study/route.ts`.

3. **Run the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Project Structure

```text
app/
  api/study/route.ts      # Server-side @google/genai endpoint (text + image -> JSON)
  globals.css             # Tailwind v4 theme variables (light/dark) & 3D flip CSS
  layout.tsx              # Fonts (Bricolage Grotesque, Plus Jakarta Sans, IBM Plex Mono) & metadata
  page.tsx                # Entry page rendering StudyWorkbench
components/
  Header.tsx              # Floating glass navigation bar & theme studio picker
  HeroSection.tsx         # Editorial hero & interactive 4-tool kit index
  InputPanel.tsx          # Ruled notes editor, image dropzone & clipboard paste
  ResultsSkeleton.tsx     # Tab-matched loading skeletons
  SummaryView.tsx         # Pinnable summary takeaways, copy button & glossary
  FlashcardsView.tsx      # Stacked 3D flip cards with shuffle & mastery tracking
  QuizView.tsx            # Scored 5-question quiz with instant feedback & review
  StudyPlanView.tsx       # Checkable 3-step plan with built-in countdown timers
  StudyWorkbench.tsx      # Main two-zone workbench layout & local history state
lib/
  themes.ts               # Theme definitions (Warm Paper default)
  study-types.ts          # Shared TypeScript interfaces
  study-utils.ts          # Input validation, schema checks, scoring & Markdown export
  study-utils.test.ts     # Unit tests (run with npx tsx --test lib/study-utils.test.ts)
```

## Scripts

```bash
npm run dev     # Start local dev server
npm run build   # Build production bundle
npm run lint    # Run ESLint checks
npx tsx --test lib/study-utils.test.ts  # Run pure-logic unit tests
```
