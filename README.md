# StudySnap AI

StudySnap AI turns messy high school class notes or photos of handwritten/textbook pages into a structured, exam-ready study kit powered by **Gemini** (`@google/genai`).

No login, no database, and zero setup beyond a single API key.

## What It Generates

1. **Cornell Summary Sheet** — 3 to 5 concise takeaways you can star/pin for review, plus a searchable key terms glossary.
2. **Stacked 3D Flip Flashcards** — Choose **5, 10, 15, 20, or 30** flashcards with physical flip animation (`Click` or `Space`), `Prev` / `Next` or arrow keys, shuffle, mastery bar, and known-card tracking.
3. **Scored Multiple-Choice Quiz** — Choose **5, 10, 15, or 20** questions with a responsive live progress tracker, keyboard shortcuts (`1`–`4`, `Enter`), instant right/wrong feedback with explanations, animated circular mastery ring review, and **Regenerate Quiz Only** (rebuilds just the quiz without overwriting summary, flashcards, or plan).
4. **3-Step Focus Plan** — Connected vertical timeline with built-in countdown Focus Timers (`Start` / `Pause` / `Reset`) for every step.

Highlights:
- **4 Studio Themes**: Defaults to **Warm Paper** and switches seamlessly between **Warm Paper**, **Studio**, **Obsidian**, and **Matcha** with smooth View Transition morphing.
- **Custom Kit Controls & Math/Formula Mode**: Pick **5 / 10 / 15 / 20 / 30** flashcards, **5 / 10 / 15 / 20** quiz questions, and toggle **Math** mode for crisp **KaTeX LaTeX** rendering across summaries, terms, flashcards, quizzes, and study plans.
- **Gemini 4 Helium Thinking Tiers**: Choose **Low**, **Medium**, or **High** reasoning depth (mapped to `medium`, `high`, and `xhigh` on `gemini-helium`).
- **Real-Time Progress Streaming**: Server-Sent Events (SSE) stream actual generation stages, live item counts, elapsed time, and a Cancel button while your study kit builds.
- **Capped Live Search with Smart Fallback**: Optional Google Search grounding is strictly capped at **at most 1 query** per kit, with zero sub-agents, and automatic multi-key failover across configured server-side Gemini API keys (`GEMINI_API_KEY`, `GEMINI_API_KEY1`, `GEMINI_API_KEY2`, ...). If Search hits your quota limit, it transparently falls back to building directly from your notes with Gemini 4 Helium and shows a clear notice.
- **Study Depth Modes**: Toggle between **Balanced**, **Exam Prep**, and **Simple** to tune Gemini's depth and quiz difficulty.
- **Combined Multi-File Context**: Attach **1 PDF at a time** (up to **4.3 MB**, read natively by Gemini) + up to **3 photos** (PNG, JPG, WebP up to 4 MB each) + **extra text notes** (or `.txt` upload up to 20,000 chars) together in one pass — **16 MB max combined** with a live usage meter.
- **Saved Kits & Markdown Export**: Recent study kits stay saved in your browser (`localStorage`), and any kit downloads cleanly as `.md`.

## Tech Stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS v4** + **KaTeX** (safe LaTeX/math rendering)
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
   # Optional automatic fallback keys:
   GEMINI_API_KEY1=your_first_key_here
   GEMINI_API_KEY2=your_second_key_here
   GEMINI_API_KEY3=your_third_key_here
   ```

   > `.env.local` is listed in `.gitignore`, so your keys stay private and are never committed to GitHub. They are read exclusively on the server inside `app/api/study/route.ts`. For Vercel deployments, add `GEMINI_API_KEY` (or `GEMINI_API_KEY1`, `GEMINI_API_KEY2`, ...) under **Settings → Environment Variables**.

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
