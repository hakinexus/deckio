import type { Metadata } from 'next';
import { Bricolage_Grotesque, Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import 'katex/dist/katex.min.css';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-bricolage',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const ibmMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'StudySnap AI — Turn Notes Into Summaries, Flashcards & Quizzes',
  description:
    'Convert messy class notes or textbook photos into concise summaries, interactive flip flashcards, scored multiple-choice quizzes, and bite-sized 3-step study plans.',
  openGraph: {
    title: 'StudySnap AI — Turn Notes Into Summaries, Flashcards & Quizzes',
    description:
      'Convert messy class notes or textbook photos into concise summaries, interactive flip flashcards, scored multiple-choice quizzes, and bite-sized 3-step study plans.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'StudySnap AI — Turn Notes Into Summaries, Flashcards & Quizzes',
    description:
      'Convert messy class notes or textbook photos into concise summaries, interactive flip flashcards, scored multiple-choice quizzes, and bite-sized 3-step study plans.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="paper"
      className={`${bricolage.variable} ${jakarta.variable} ${ibmMono.variable}`}
      suppressHydrationWarning
    >
      <body className="studio-backdrop min-h-screen antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
