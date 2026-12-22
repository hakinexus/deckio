'use client';

import katex from 'katex';
import { Fragment, useMemo } from 'react';
import { splitMathSegments } from '@/lib/study-utils';

interface MathTextProps {
  text: string;
  enabled?: boolean;
  className?: string;
}

export default function MathText({ text, enabled = true, className }: MathTextProps) {
  const segments = useMemo(() => {
    if (!enabled || !text) return null;
    const hasMarker =
      text.includes('$') || text.includes('\\(') || text.includes('\\[');
    if (!hasMarker) return null;
    const parsed = splitMathSegments(text);
    const hasMath = parsed.some((seg) => seg.type !== 'text');
    return hasMath ? parsed : null;
  }, [text, enabled]);

  if (!segments) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <Fragment key={idx}>{seg.value}</Fragment>;
        }
        const html = katex.renderToString(seg.value, {
          displayMode: seg.type === 'display',
          throwOnError: false,
          strict: 'ignore',
          trust: false,
        });
        if (seg.type === 'display') {
          return (
            <span
              key={idx}
              className="math-display my-1.5 block max-w-full overflow-x-auto py-0.5 text-center"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }
        return (
          <span
            key={idx}
            className="math-inline inline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}
