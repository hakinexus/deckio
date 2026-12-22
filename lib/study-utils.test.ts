import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCombinedUploadBytes,
  calculateQuizScore,
  classifyUploadFile,
  countWords,
  detectJsonProgress,
  estimateBase64Bytes,
  estimateReadMinutes,
  extractJsonText,
  formatCountdown,
  formatFileSize,
  formatSseEvent,
  formatStudyKitAsMarkdown,
  mapThinkingChoiceToApiLevel,
  MAX_PDF_BYTES,
  normalizeFlashcardCount,
  normalizeQuizCount,
  normalizeStudyMode,
  normalizeThinkingChoice,
  parseAndValidateQuizOnly,
  parseAndValidateStudyKit,
  parseSseChunk,
  resolveGeminiApiKeys,
  sanitizeGroundingSources,
  shuffleItems,
  splitMathSegments,
  stepIndex,
  upsertSavedSession,
  validateTextFileContent,
  validateTextNotes,
  validateUploadedImage,
  validateUploadedPdf,
} from './study-utils';

const VALID_SAMPLE_KIT = {
  title: 'Cellular Respiration Overview',
  subject: 'Biology',
  summary: [
    'Cells break down glucose with oxygen to produce ATP, carbon dioxide, and water.',
    'Glycolysis occurs in the cytoplasm without requiring oxygen.',
    'Oxidative phosphorylation yields the largest share of ATP using a proton gradient.',
  ],
  keyTerms: [
    { term: 'ATP', definition: 'Primary energy-carrying molecule used by cells.' },
    { term: 'Glycolysis', definition: 'Anaerobic pathway splitting glucose into two pyruvate.' },
  ],
  flashcards: [
    { question: 'Where does glycolysis occur?', answer: 'In the cytoplasm.', hint: 'Outside mitochondria' },
    { question: 'What is the final electron acceptor in the ETC?', answer: 'Oxygen (O2).', hint: 'Forms water' },
    { question: 'How many turns of the Krebs cycle per glucose?', answer: 'Two turns.', hint: 'One per pyruvate' },
    { question: 'What powers ATP synthase?', answer: 'H+ proton gradient.', hint: 'Chemiosmosis' },
    { question: 'What does fermentation regenerate?', answer: 'NAD+ so glycolysis keeps running.', hint: 'Electron carrier' },
  ],
  quiz: [
    {
      question: 'Which stage takes place in the cytoplasm?',
      options: ['Glycolysis', 'Krebs cycle', 'ETC', 'Pyruvate oxidation'],
      correctIndex: 0,
      explanation: 'Glycolysis breaks down glucose in the cytosol.',
    },
    {
      question: 'Which molecule is the final electron acceptor?',
      options: ['CO2', 'O2', 'Glucose', 'NAD+'],
      correctIndex: 1,
      explanation: 'Oxygen accepts electrons and combines with protons to form water.',
    },
    {
      question: 'How many pyruvate molecules come from one glucose?',
      options: ['1', '2', '3', '4'],
      correctIndex: 1,
      explanation: 'A 6-carbon glucose splits into two 3-carbon pyruvates.',
    },
    {
      question: 'Where is the citric acid cycle located?',
      options: ['Nucleus', 'Cytoplasm', 'Mitochondrial matrix', 'Plasma membrane'],
      correctIndex: 2,
      explanation: 'Krebs cycle enzymes reside in the mitochondrial matrix.',
    },
    {
      question: 'Which process yields the most ATP per glucose?',
      options: ['Glycolysis', 'Fermentation', 'Krebs cycle', 'Oxidative phosphorylation'],
      correctIndex: 3,
      explanation: 'Chemiosmosis drives ~26–28 ATP during oxidative phosphorylation.',
    },
  ],
  studyPlan: [
    {
      title: 'Map the three stages',
      durationMinutes: 6,
      action: 'Sketch cytoplasm, matrix, and inner membrane and label ATP output.',
      focusGoal: 'Lock in where each stage happens.',
    },
    {
      title: 'Drill the flashcards',
      durationMinutes: 8,
      action: 'Go through all 5 cards aloud before flipping.',
      focusGoal: 'Build active recall of key molecules.',
    },
    {
      title: 'Retake the quiz cold',
      durationMinutes: 6,
      action: 'Complete all 5 quiz questions without peeking at notes.',
      focusGoal: 'Aim for 5/5 mastery.',
    },
  ],
};

test('countWords counts whitespace-separated words accurately', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords('ATP powers   cellular\nwork'), 4);
});

test('validateTextNotes enforces empty, minimum, and valid bounds', () => {
  assert.equal(validateTextNotes('   ').valid, false);
  assert.equal(validateTextNotes('too short').valid, false);
  const ok = validateTextNotes('Glycolysis splits glucose into two pyruvate molecules inside the cytoplasm.');
  assert.equal(ok.valid, true);
});

test('validateUploadedImage verifies MIME type, base64 characters, and size', () => {
  const badMime = validateUploadedImage({ mimeType: 'image/svg+xml', base64: 'YWJj' });
  assert.equal(badMime.valid, false);

  const badBase64 = validateUploadedImage({ mimeType: 'image/png', base64: 'not valid!!' });
  assert.equal(badBase64.valid, false);

  const valid = validateUploadedImage({ mimeType: 'image/png', base64: 'YWJjZA==' });
  assert.equal(valid.valid, true);
  assert.equal(estimateBase64Bytes('YWJjZA=='), 4);
});

test('parseAndValidateStudyKit accepts complete structured data and clamps counts', () => {
  const kit = parseAndValidateStudyKit(VALID_SAMPLE_KIT);
  assert.equal(kit.summary.length, 3);
  assert.equal(kit.flashcards.length, 5);
  assert.equal(kit.quiz.length, 5);
  assert.equal(kit.studyPlan.length, 3);
  assert.equal(kit.flashcards[0].id, 'fc-1');
  assert.equal(kit.quiz[2].id, 'q-3');
});

test('parseAndValidateStudyKit rejects incomplete or invalid quiz payloads', () => {
  assert.throws(() => parseAndValidateStudyKit(null));
  assert.throws(() =>
    parseAndValidateStudyKit({
      ...VALID_SAMPLE_KIT,
      summary: ['only one'],
    })
  );
  assert.throws(() =>
    parseAndValidateStudyKit({
      ...VALID_SAMPLE_KIT,
      quiz: VALID_SAMPLE_KIT.quiz.map((q, i) => (i === 0 ? { ...q, correctIndex: 7 } : q)),
    })
  );
});

test('calculateQuizScore tallies correct, answered, and rounded percentage', () => {
  const kit = parseAndValidateStudyKit(VALID_SAMPLE_KIT);
  const partial = calculateQuizScore(kit.quiz, { 'q-1': 0, 'q-2': 0 });
  assert.deepEqual(partial, { correct: 1, answered: 2, total: 5, percentage: 20 });

  const perfect = calculateQuizScore(kit.quiz, {
    'q-1': 0,
    'q-2': 1,
    'q-3': 1,
    'q-4': 2,
    'q-5': 3,
  });
  assert.deepEqual(perfect, { correct: 5, answered: 5, total: 5, percentage: 100 });
});

test('stepIndex wraps cleanly forward and backward', () => {
  assert.equal(stepIndex(0, -1, 5), 4);
  assert.equal(stepIndex(4, 1, 5), 0);
  assert.equal(stepIndex(2, 1, 5), 3);
  assert.equal(stepIndex(0, 1, 0), 0);
});

test('shuffleItems returns a new array containing the same elements', () => {
  const input = [1, 2, 3, 4, 5];
  const shuffled = shuffleItems(input, () => 0.25);
  assert.equal(shuffled.length, input.length);
  assert.notEqual(shuffled, input);
  assert.deepEqual([...shuffled].sort(), input);
});

test('formatStudyKitAsMarkdown exports all four sections cleanly', () => {
  const kit = parseAndValidateStudyKit(VALID_SAMPLE_KIT);
  const md = formatStudyKitAsMarkdown(kit);
  assert.match(md, /# Cellular Respiration Overview/);
  assert.match(md, /## Summary/);
  assert.match(md, /## Flashcards/);
  assert.match(md, /## Quiz/);
  assert.match(md, /## 3-Step Study Plan/);
});

test('normalizeStudyMode falls back safely to balanced for unknown values', () => {
  assert.equal(normalizeStudyMode('exam'), 'exam');
  assert.equal(normalizeStudyMode('simple'), 'simple');
  assert.equal(normalizeStudyMode('balanced'), 'balanced');
  assert.equal(normalizeStudyMode('unknown'), 'balanced');
  assert.equal(normalizeStudyMode(undefined), 'balanced');
});

test('formatCountdown formats mm:ss with zero padding and safe floor', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(-12), '00:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(600), '10:00');
});

test('estimateReadMinutes calculates reading time accurately', () => {
  assert.equal(estimateReadMinutes(''), 0);
  assert.equal(estimateReadMinutes('one two three'), 1);
  assert.equal(estimateReadMinutes(new Array(400).fill('word').join(' ')), 2);
});

test('upsertSavedSession deduplicates by id, prepends newest, and respects limit', () => {
  const kit = parseAndValidateStudyKit(VALID_SAMPLE_KIT);
  const s1 = { id: 'a', createdAt: 1, studyMode: 'balanced' as const, kit };
  const s2 = { id: 'b', createdAt: 2, studyMode: 'exam' as const, kit };
  const s3 = { id: 'c', createdAt: 3, studyMode: 'simple' as const, kit };
  const s1Updated = { id: 'a', createdAt: 4, studyMode: 'exam' as const, kit };

  let list = upsertSavedSession([], s1, 2);
  list = upsertSavedSession(list, s2, 2);
  assert.deepEqual(list.map((s) => s.id), ['b', 'a']);

  list = upsertSavedSession(list, s3, 2);
  assert.deepEqual(list.map((s) => s.id), ['c', 'b']);

  list = upsertSavedSession(list, s1Updated, 2);
  assert.deepEqual(list.map((s) => s.id), ['a', 'c']);
});

test('normalizeThinkingChoice and mapThinkingChoiceToApiLevel enforce exact requested mapping', () => {
  assert.equal(normalizeThinkingChoice('low'), 'low');
  assert.equal(normalizeThinkingChoice('medium'), 'medium');
  assert.equal(normalizeThinkingChoice('high'), 'high');
  assert.equal(normalizeThinkingChoice('invalid'), 'medium');
  assert.equal(normalizeThinkingChoice(undefined), 'medium');

  assert.equal(mapThinkingChoiceToApiLevel('low'), 'medium');
  assert.equal(mapThinkingChoiceToApiLevel('medium'), 'high');
  assert.equal(mapThinkingChoiceToApiLevel('high'), 'xhigh');
});

test('sanitizeGroundingSources deduplicates, strips unsafe protocols, and sets fallback titles', () => {
  const result = sanitizeGroundingSources([
    { url: 'https://www.nasa.gov/mission', title: 'NASA Mission' },
    { url: 'https://www.nasa.gov/mission', title: 'Duplicate NASA' },
    { url: 'javascript:alert(1)', title: 'Unsafe' },
    { url: 'data:text/html,hi', title: 'Data URL' },
    { url: 'https://example.org/study', title: '  ' },
    { url: 'not-a-url', title: 'Broken' },
  ]);

  assert.equal(result.length, 2);
  assert.deepEqual(result[0], {
    url: 'https://www.nasa.gov/mission',
    title: 'NASA Mission',
    hostname: 'nasa.gov',
  });
  assert.deepEqual(result[1], {
    url: 'https://example.org/study',
    title: 'example.org',
    hostname: 'example.org',
  });
});

test('extractJsonText unwraps markdown json fences cleanly', () => {
  assert.equal(extractJsonText('```json\n{"ok":true}\n```'), '{"ok":true}');
  assert.equal(extractJsonText('{"ok":true}'), '{"ok":true}');
});

test('formatStudyKitAsMarkdown appends Sources section when grounded sources exist', () => {
  const kit = parseAndValidateStudyKit(VALID_SAMPLE_KIT);
  const md = formatStudyKitAsMarkdown({
    ...kit,
    sources: [
      { url: 'https://example.edu/bio', title: 'Bio Reference', hostname: 'example.edu' },
    ],
  });
  assert.match(md, /## Sources/);
  assert.match(md, /\[Bio Reference\]\(https:\/\/example\.edu\/bio\)/);
});

test('detectJsonProgress accurately detects active phase and item counts from partial JSON', () => {
  const s1 = detectJsonProgress('{"title":"Bio","summary":["One","Two"');
  assert.equal(s1.stage, 'writing_summary');
  assert.equal(s1.counts.summary, 2);
  assert.equal(s1.counts.flashcards, 0);

  const s2 = detectJsonProgress(
    '{"summary":["A","B","C"],"keyTerms":[{"term":"ATP","definition":"Energy"}],"flashcards":[{"question":"Q1"},{"question":"Q2"}'
  );
  assert.equal(s2.stage, 'writing_flashcards');
  assert.equal(s2.counts.summary, 3);
  assert.equal(s2.counts.keyTerms, 1);
  assert.equal(s2.counts.flashcards, 2);

  const s3 = detectJsonProgress(
    '{"summary":["A","B","C"],"flashcards":[{},{},{},{},{}],"quiz":[{},{},{}],"studyPlan":[{}'
  );
  assert.equal(s3.stage, 'writing_plan');
  assert.equal(s3.counts.quiz, 3);
  assert.equal(s3.counts.studyPlan, 1);
});

test('formatSseEvent and parseSseChunk handle complete and split SSE frames cleanly', () => {
  const frame1 = formatSseEvent('progress', { stage: 'thinking', elapsedMs: 1200 });
  const frame2 = formatSseEvent('complete', { ok: true });
  const combined = frame1 + frame2.slice(0, 14);

  const first = parseSseChunk(combined);
  assert.equal(first.events.length, 1);
  assert.equal(first.events[0].event, 'progress');
  assert.deepEqual(JSON.parse(first.events[0].data), { stage: 'thinking', elapsedMs: 1200 });

  const second = parseSseChunk(first.rest + frame2.slice(14));
  assert.equal(second.events.length, 1);
  assert.equal(second.events[0].event, 'complete');
  assert.deepEqual(JSON.parse(second.events[0].data), { ok: true });
  assert.equal(second.rest, '');
});

test('classifyUploadFile detects images, pdf, and txt using MIME or filename fallback', () => {
  assert.equal(classifyUploadFile({ type: 'application/pdf', name: 'notes' }), 'pdf');
  assert.equal(classifyUploadFile({ type: '', name: 'chapter-4.PDF' }), 'pdf');
  assert.equal(classifyUploadFile({ type: 'text/plain', name: 'outline.log' }), 'text');
  assert.equal(classifyUploadFile({ type: '', name: 'lecture.txt' }), 'text');
  assert.equal(classifyUploadFile({ type: 'image/webp', name: 'board.webp' }), 'image');
  assert.equal(classifyUploadFile({ type: 'application/zip', name: 'archive.zip' }), 'unsupported');
});

test('formatFileSize formats bytes, kilobytes, and megabytes cleanly', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2 KB');
  assert.equal(formatFileSize(1536 * 1024), '1.5 MB');
});

test('validateUploadedPdf validates MIME, base64, and PDF magic header', () => {
  const validBase64 = Buffer.from('%PDF-1.4\n%StudySnap test\n').toString('base64');
  const ok = validateUploadedPdf({
    mimeType: 'application/pdf',
    base64: validBase64,
    fileName: 'bio.pdf',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.value.fileName, 'bio.pdf');
    assert.ok((ok.value.sizeBytes ?? 0) > 10);
  }

  const fakeHeader = Buffer.from('not a pdf file at all').toString('base64');
  assert.equal(
    validateUploadedPdf({ mimeType: 'application/pdf', base64: fakeHeader }).valid,
    false
  );
  assert.equal(
    validateUploadedPdf({ mimeType: 'text/plain', base64: validBase64 }).valid,
    false
  );

  // Rejects PDFs larger than 4.3 MB
  const overLimitBytes = MAX_PDF_BYTES + 1024;
  const oversizedPdf = Buffer.concat([
    Buffer.from('%PDF-1.4\n'),
    Buffer.alloc(overLimitBytes, 65),
  ]).toString('base64');
  const oversizedResult = validateUploadedPdf({
    mimeType: 'application/pdf',
    base64: oversizedPdf,
  });
  assert.equal(oversizedResult.valid, false);
});

test('validateTextFileContent strips BOM and validates bounds', () => {
  const bomText = '\uFEFF  Mitosis divides a eukaryotic cell nucleus into two identical daughter nuclei.  ';
  const ok = validateTextFileContent(bomText);
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.ok(ok.value.startsWith('Mitosis'));
  }
  assert.equal(validateTextFileContent('   ').valid, false);
  assert.equal(validateTextFileContent('short').valid, false);
  assert.equal(validateTextFileContent('a'.repeat(20001)).valid, false);
});

test('normalizeFlashcardCount and normalizeQuizCount enforce exact supported tiers', () => {
  assert.equal(normalizeFlashcardCount(5), 5);
  assert.equal(normalizeFlashcardCount(10), 10);
  assert.equal(normalizeFlashcardCount(15), 15);
  assert.equal(normalizeFlashcardCount(20), 20);
  assert.equal(normalizeFlashcardCount(30), 30);
  assert.equal(normalizeFlashcardCount(25), 5);
  assert.equal(normalizeFlashcardCount(99), 5);

  assert.equal(normalizeQuizCount(5), 5);
  assert.equal(normalizeQuizCount(10), 10);
  assert.equal(normalizeQuizCount(15), 15);
  assert.equal(normalizeQuizCount(20), 20);
  assert.equal(normalizeQuizCount(30), 5);
});

test('calculateCombinedUploadBytes sums PDF and multiple image payloads accurately', () => {
  const total = calculateCombinedUploadBytes(
    { sizeBytes: 1200 },
    [{ sizeBytes: 800 }, { base64: 'YWJjZA==' }]
  );
  assert.equal(total, 2004);
});

test('parseAndValidateQuizOnly accepts dynamic quiz counts and rejects invalid entries', () => {
  const questions = VALID_SAMPLE_KIT.quiz;
  const parsed = parseAndValidateQuizOnly({ quiz: questions }, 5);
  assert.equal(parsed.length, 5);
  assert.equal(parsed[0].id, 'q-1');
  assert.throws(() => parseAndValidateQuizOnly({ quiz: questions.slice(0, 2) }, 5));

  const namedQuestions = questions.map((q) => ({
    question: q.question,
    optionA: `$x = 1$ (${q.options[0]})`,
    optionB: `$x = 2$ (${q.options[1]})`,
    optionC: `$x = 3$ (${q.options[2]})`,
    optionD: `$x = 4$ (${q.options[3]})`,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  }));
  const parsedNamed = parseAndValidateQuizOnly({ quiz: namedQuestions }, 5);
  assert.equal(parsedNamed.length, 5);
  assert.ok(parsedNamed[0].options[0].startsWith('$x = 1$'));
  assert.equal(parsedNamed[0].options.length, 4);
});

test('splitMathSegments parses inline and display LaTeX while ignoring currency amounts', () => {
  assert.deepEqual(splitMathSegments('Cost is $5 or $10 total.'), [
    { type: 'text', value: 'Cost is $5 or $10 total.' },
  ]);

  assert.deepEqual(splitMathSegments('Use $E = mc^2$ and $$a^2 + b^2 = c^2$$!'), [
    { type: 'text', value: 'Use ' },
    { type: 'inline', value: 'E = mc^2' },
    { type: 'text', value: ' and ' },
    { type: 'display', value: 'a^2 + b^2 = c^2' },
    { type: 'text', value: '!' },
  ]);

  assert.deepEqual(splitMathSegments('Water is \\(H_2O\\) and \\[\nF = ma\n\\]'), [
    { type: 'text', value: 'Water is ' },
    { type: 'inline', value: 'H_2O' },
    { type: 'text', value: ' and ' },
    { type: 'display', value: 'F = ma' },
  ]);
});

test('resolveGeminiApiKeys resolves numbered keys in order, deduplicates, and ignores placeholders', () => {
  assert.equal(MAX_PDF_BYTES, Math.floor(4.3 * 1024 * 1024));

  const keys = resolveGeminiApiKeys({
    GEMINI_API_KEY: 'MY_GEMINI_API_KEY',
    GEMINI_API_KEY10: 'key-10',
    GEMINI_API_KEY2: 'key-2',
    GEMINI_API_KEY1: 'key-1',
    GEMINI_API_KEY3: 'key-3',
    GEMINI_API_KEY_4: 'key-4',
    GEMINI_API_KEYS: 'key-2, key-5\nYOUR_GEMINI_API_KEY_HERE; key-6',
  });

  assert.deepEqual(keys, ['key-1', 'key-2', 'key-3', 'key-4', 'key-10', 'key-5', 'key-6']);

  const withPrimary = resolveGeminiApiKeys({
    GEMINI_API_KEY: 'primary-key',
    GEMINI_API_KEY1: 'backup-1',
    GEMINI_API_KEY2: 'primary-key',
  });
  assert.deepEqual(withPrimary, ['primary-key', 'backup-1']);
});
