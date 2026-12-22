# StudySnap AI

StudySnap AI turns messy high school class notes or photos of handwritten/textbook pages into a structured, exam-ready study kit powered by **Gemini** (`@google/genai`).

No login, no database, and zero setup beyond a single API key.

## What It Generates

1. **Concise Summary** — 3 to 5 high-signal bullet-point takeaways plus a key terms glossary.
2. **5 Flip-Card Flashcards** — Click (or press `Space`) to flip between question and answer, navigate with `Prev` / `Next` or arrow keys, shuffle the deck, and mark cards you know.
3. **5-Question Multiple-Choice Quiz** — Instant right/wrong feedback with clear explanations, live progress bar, final score review screen, and one-click retake.
4. **3-Step Study Plan** — A quick, timed checklist tailored to the trickiest concepts in your notes, with interactive completion tracking.

Bonus features:
- **Photo & Clipboard Upload**: Drop, browse, or paste (`Ctrl/Cmd+V`) a photo of handwritten notes or textbook pages (PNG, JPG, WebP up to 4 MB).
- **One-Click Sample Notes**: Switch between AP Biology (*Cellular Respiration*) and World History (*Causes of World War I*) to test instantly.
- **Light & Dark Mode**: Persistent theme toggle tuned for readable contrast in both modes.
- **Markdown Export**: Copy your summary or download the full study kit as a `.md` file.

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
  Header.tsx              # Top navigation bar & light/dark toggle
  InputPanel.tsx          # Textarea, image dropzone, clipboard paste & sample notes
  ResultsSkeleton.tsx     # Tab-matched loading skeletons
  SummaryView.tsx         # Summary takeaways, copy button & key terms
  FlashcardsView.tsx      # 3D flip cards with shuffle, Prev/Next & known tracking
  QuizView.tsx            # Scored 5-question quiz with instant feedback & review
  StudyPlanView.tsx       # Checkable 3-step timed study plan
  StudyWorkbench.tsx      # Main two-zone workbench layout & state
lib/
  sample-notes.ts         # AP Biology & World History example notes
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
