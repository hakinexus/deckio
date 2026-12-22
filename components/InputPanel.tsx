'use client';

import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  AlignLeft,
  ArrowRight,
  Brain,
  FileText,
  FileUp,
  Globe,
  Loader2,
  Plus,
  Sigma,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  FlashcardCount,
  InputMode,
  QuizCount,
  ThinkingChoice,
  UploadedImagePayload,
  UploadedPdfPayload,
} from '@/lib/study-types';
import {
  FLASHCARD_COUNTS,
  MAX_COMBINED_UPLOAD_BYTES,
  MAX_IMAGES_COUNT,
  MAX_IMAGE_BYTES,
  MAX_NOTES_LENGTH,
  MAX_PDF_BYTES,
  MAX_TXT_BYTES,
  QUIZ_COUNTS,
  calculateCombinedUploadBytes,
  classifyUploadFile,
  countWords,
  estimateReadMinutes,
  formatFileSize,
  validateTextFileContent,
} from '@/lib/study-utils';

export interface ImageAttachmentItem {
  id: string;
  payload: UploadedImagePayload;
  previewUrl: string;
}

interface InputPanelProps {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  images: ImageAttachmentItem[];
  onImageAdded: (item: ImageAttachmentItem) => void;
  onImageRemove: (id: string) => void;
  pdf: UploadedPdfPayload | null;
  onPdfSelected: (payload: UploadedPdfPayload) => void;
  onPdfClear: () => void;
  loadedTextFileName: string | null;
  onTextFileLoaded: (content: string, fileName: string) => void;
  onClearLoadedTextFile: () => void;
  onClearAll: () => void;
  onGenerate: () => void;
  isLoading: boolean;
  validationError: string | null;
  onValidationError: (msg: string | null) => void;
  thinkingChoice: ThinkingChoice;
  onThinkingChoiceChange: (choice: ThinkingChoice) => void;
  useWebSearch: boolean;
  onUseWebSearchChange: (enabled: boolean) => void;
  flashcardCount: FlashcardCount;
  onFlashcardCountChange: (count: FlashcardCount) => void;
  quizCount: QuizCount;
  onQuizCountChange: (count: QuizCount) => void;
  mathMode: boolean;
  onMathModeChange: (enabled: boolean) => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

const THINKING_OPTIONS: Array<{
  id: ThinkingChoice;
  label: string;
  hint: string;
}> = [
  { id: 'low', label: 'Low', hint: 'Faster reasoning (API: medium)' },
  { id: 'medium', label: 'Medium', hint: 'Deep reasoning (API: high)' },
  { id: 'high', label: 'High', hint: 'Maximum reasoning (API: xhigh)' },
];

export default function InputPanel({
  mode,
  onModeChange,
  notes,
  onNotesChange,
  images,
  onImageAdded,
  onImageRemove,
  pdf,
  onPdfSelected,
  onPdfClear,
  loadedTextFileName,
  onTextFileLoaded,
  onClearLoadedTextFile,
  onClearAll,
  onGenerate,
  isLoading,
  validationError,
  onValidationError,
  thinkingChoice,
  onThinkingChoiceChange,
  useWebSearch,
  onUseWebSearchChange,
  flashcardCount,
  onFlashcardCountChange,
  quizCount,
  onQuizCountChange,
  mathMode,
  onMathModeChange,
  textareaRef,
}: InputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [ruledLines, setRuledLines] = useState(false);

  const wordCount = countWords(notes);
  const charCount = notes.length;
  const readMins = estimateReadMinutes(notes);
  const hasFiles = Boolean(pdf) || images.length > 0;
  const hasAnyInput = notes.trim().length > 0 || hasFiles;

  const combinedBytes = calculateCombinedUploadBytes(
    pdf,
    images.map((item) => item.payload)
  );
  const usagePct = Math.min(100, Math.round((combinedBytes / MAX_COMBINED_UPLOAD_BYTES) * 100));
  const canAddMoreFiles =
    combinedBytes < MAX_COMBINED_UPLOAD_BYTES && (!pdf || images.length < MAX_IMAGES_COUNT);

  const attachedSummary = [
    pdf ? '1 PDF' : '',
    images.length > 0 ? `${images.length} ${images.length === 1 ? 'photo' : 'photos'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  function processSingleFile(
    file: File,
    runningBytesRef: { current: number },
    imageCountRef: { current: number },
    hasPdfRef: { current: boolean },
    batchErrorRef: { current: boolean }
  ) {
    const reportBatchError = (message: string) => {
      batchErrorRef.current = true;
      onValidationError(message);
    };

    const kind = classifyUploadFile(file);

    if (kind === 'unsupported') {
      reportBatchError('Please choose PDF (.pdf), text (.txt), or PNG/JPG/WebP photos.');
      return;
    }

    if (kind === 'text') {
      if (file.size > MAX_TXT_BYTES) {
        reportBatchError('Text file must be smaller than 2 MB.');
        return;
      }
      file
        .text()
        .then((raw) => {
          const check = validateTextFileContent(raw);
          if (!check.valid) {
            reportBatchError(check.error);
            return;
          }
          if (!batchErrorRef.current) {
            onValidationError(null);
          }
          onTextFileLoaded(check.value, file.name || 'notes.txt');
        })
        .catch(() => {
          reportBatchError('Could not read the selected .txt file.');
        });
      return;
    }

    if (kind === 'pdf') {
      if (hasPdfRef.current) {
        reportBatchError(
          'Only one PDF file can be uploaded at a time. Remove the current PDF first.'
        );
        return;
      }
      if (file.size > MAX_PDF_BYTES) {
        reportBatchError('PDF must be 4.3 MB or smaller. Try compressing or splitting pages.');
        return;
      }
      const projectedBytes = runningBytesRef.current + file.size;
      if (projectedBytes > MAX_COMBINED_UPLOAD_BYTES) {
        reportBatchError(
          `Adding "${file.name}" would exceed the 16 MB combined file limit.`
        );
        return;
      }
      hasPdfRef.current = true;
      runningBytesRef.current = projectedBytes;
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result !== 'string') {
          reportBatchError('Could not read the selected PDF file.');
          return;
        }
        const commaIndex = result.indexOf(',');
        if (commaIndex === -1) {
          reportBatchError('Could not parse the selected PDF file.');
          return;
        }
        const base64 = result.slice(commaIndex + 1).trim();
        if (!base64.startsWith('JVBERi0')) {
          reportBatchError('This file does not appear to be a valid PDF document.');
          return;
        }
        if (!batchErrorRef.current) {
          onValidationError(null);
        }
        onPdfSelected({
          base64,
          mimeType: 'application/pdf',
          fileName: file.name || 'document.pdf',
          sizeBytes: file.size,
        });
        onModeChange('image');
      };
      reader.onerror = () => {
        reportBatchError('Could not read the selected PDF file.');
      };
      reader.readAsDataURL(file);
      return;
    }

    // Image branch
    if (imageCountRef.current >= MAX_IMAGES_COUNT) {
      reportBatchError(`You can attach up to ${MAX_IMAGES_COUNT} photos together.`);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reportBatchError('Each photo must be smaller than 4 MB. Try cropping or compressing it.');
      return;
    }
    if (runningBytesRef.current + file.size > MAX_COMBINED_UPLOAD_BYTES) {
      reportBatchError(
        `Adding "${file.name}" would exceed the 16 MB combined file limit.`
      );
      return;
    }

    imageCountRef.current += 1;
    runningBytesRef.current += file.size;

    const mimeType =
      file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/webp'
        ? file.type
        : /\.png$/i.test(file.name)
        ? 'image/png'
        : /\.webp$/i.test(file.name)
        ? 'image/webp'
        : 'image/jpeg';

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reportBatchError('Could not read the selected image file.');
        return;
      }
      const commaIndex = result.indexOf(',');
      if (commaIndex === -1) {
        reportBatchError('Could not parse the selected image file.');
        return;
      }
      const base64 = result.slice(commaIndex + 1);
      const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      if (!batchErrorRef.current) {
        onValidationError(null);
      }
      onImageAdded({
        id,
        previewUrl: result,
        payload: {
          id,
          base64,
          mimeType,
          fileName: file.name || 'notes-photo',
          sizeBytes: file.size,
        },
      });
      onModeChange('image');
    };
    reader.onerror = () => {
      reportBatchError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  }

  function processUploadedFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    onValidationError(null);
    const runningBytesRef = { current: combinedBytes };
    const imageCountRef = { current: images.length };
    const hasPdfRef = { current: Boolean(pdf) };
    const batchErrorRef = { current: false };
    for (const file of files) {
      processSingleFile(file, runningBytesRef, imageCountRef, hasPdfRef, batchErrorRef);
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      processUploadedFiles(event.target.files);
    }
    event.target.value = '';
  }

  function handleDrop(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      processUploadedFiles(event.dataTransfer.files);
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith('image/') || item.type === 'application/pdf') {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      event.preventDefault();
      processUploadedFiles(pastedFiles);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !isLoading) {
      event.preventDefault();
      onGenerate();
    }
  }

  return (
    <section
      aria-label="Study material input"
      onPaste={handlePaste}
      onDragOver={(event) => {
        if (mode === 'text' && Array.from(event.dataTransfer.types).includes('Files')) {
          event.preventDefault();
        }
      }}
      onDrop={(event) => {
        if (mode === 'text' && event.dataTransfer.files.length > 0) {
          handleDrop(event);
        }
      }}
      className="studio-card flex flex-col rounded-3xl p-4 sm:p-5"
    >
      {/* Hidden shared multi-file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,application/pdf,.pdf,text/plain,.txt"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Choose PDF, text file, or photos of your class notes"
      />

      {/* Segmented Mode Bar */}
      <div className="flex flex-nowrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3.5">
        <div
          role="tablist"
          aria-label="Input method"
          className="inline-flex shrink-0 rounded-xl bg-[var(--surface-subtle)] p-1"
        >
          <button
            type="button"
            role="tab"
            id="input-tab-text"
            aria-selected={mode === 'text'}
            onClick={() => {
              onModeChange('text');
              onValidationError(null);
            }}
            className={`relative flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 sm:px-3.5 ${
              mode === 'text'
                ? 'text-[var(--ink)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {mode === 'text' && (
              <motion.span
                layoutId="input-mode-thumb"
                transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                className="absolute inset-0 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] shadow-xs"
                aria-hidden="true"
              />
            )}
            <FileText className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
            <span className="relative z-10">Paste Notes</span>
          </button>

          <button
            type="button"
            role="tab"
            id="input-tab-image"
            aria-selected={mode === 'image'}
            onClick={() => {
              onModeChange('image');
              onValidationError(null);
            }}
            className={`relative flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 sm:px-3.5 ${
              mode === 'image'
                ? 'text-[var(--ink)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            {mode === 'image' && (
              <motion.span
                layoutId="input-mode-thumb"
                transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                className="absolute inset-0 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] shadow-xs"
                aria-hidden="true"
              />
            )}
            <FileUp className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
            <span className="relative z-10">
              Upload Files
              {hasFiles ? ` (${(pdf ? 1 : 0) + images.length})` : ''}
            </span>
          </button>
        </div>

        {hasAnyInput && (
          <button
            type="button"
            onClick={onClearAll}
            disabled={isLoading}
            aria-label="Clear notes and files"
            className="flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--danger)] disabled:opacity-50 sm:px-2.5"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Main Editor / Combined Multi-File Dropzone */}
      <div className="mt-4 flex flex-col gap-3.5">
        {mode === 'text' ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="class-notes-input"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Your class notes
              </label>

              <div className="flex items-center gap-2.5">
                <span className="font-mono-nums text-[11px] text-[var(--ink-muted)]">
                  {wordCount} words{readMins > 0 ? ` · ~${readMins}m read` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setRuledLines((prev) => !prev)}
                  aria-pressed={ruledLines}
                  title="Toggle notebook ruled lines"
                  className={`flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                    ruledLines
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <AlignLeft className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Lines</span>
                </button>
              </div>
            </div>

            {hasFiles && (
              <button
                type="button"
                onClick={() => onModeChange('image')}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 px-3 py-1.5 text-left text-xs transition-colors hover:bg-[var(--accent-soft)]"
              >
                <span className="min-w-0 truncate font-medium text-[var(--ink)]">
                  Combined with {attachedSummary}
                </span>
                <span className="font-mono-nums shrink-0 text-[11px] font-semibold text-[var(--accent-text)]">
                  {formatFileSize(combinedBytes)} / 16 MB
                </span>
              </button>
            )}

            {loadedTextFileName && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/55 px-3 py-1.5 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 text-[var(--ink)]">
                  <FileText
                    className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium">Loaded {loadedTextFileName}</span>
                </span>
                <button
                  type="button"
                  onClick={onClearLoadedTextFile}
                  aria-label="Remove loaded file label"
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--ink-muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            )}

            <textarea
              ref={textareaRef}
              id="class-notes-input"
              value={notes}
              onChange={(event) => {
                onNotesChange(event.target.value);
                if (validationError) onValidationError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Paste lecture notes, equations, or drop a .pdf, .txt, or photo to combine..."
              maxLength={MAX_NOTES_LENGTH}
              rows={9}
              className={`min-h-[212px] w-full resize-y rounded-2xl border border-[var(--border)] bg-[var(--canvas)] px-4 py-3.5 text-[14.5px] text-[var(--ink)] placeholder:text-[var(--ink-muted)]/85 transition-all duration-150 focus:border-[var(--accent)] focus:bg-[var(--surface-elevated)] focus:shadow-[0_0_0_3px_var(--accent-ring)] focus:outline-none sm:min-h-[238px] ${
                ruledLines ? 'notebook-lines' : 'leading-relaxed'
              }`}
            />

            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
              <span className="truncate">Tip: Combine notes with a PDF + up to 3 photos</span>
              <span className="font-mono-nums shrink-0">
                {charCount.toLocaleString()}/{MAX_NOTES_LENGTH.toLocaleString()}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span className="whitespace-nowrap text-xs font-semibold text-[var(--ink-secondary)]">
                Combined files context
              </span>
              <span className="font-mono-nums whitespace-nowrap text-[11px] text-[var(--ink-muted)]">
                1 PDF (4.3 MB) · 3 photos
              </span>
            </div>

            {!hasFiles ? (
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`relative flex min-h-[212px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed px-5 py-7 text-center transition-colors duration-150 sm:min-h-[228px] ${
                  isDragging
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)] bg-[var(--canvas)] hover:border-[var(--accent)]/60'
                }`}
              >
                <span className="pointer-events-none absolute left-3 top-3 h-4 w-4 rounded-tl-md border-l-2 border-t-2 border-[var(--accent)]/60" aria-hidden="true" />
                <span className="pointer-events-none absolute right-3 top-3 h-4 w-4 rounded-tr-md border-r-2 border-t-2 border-[var(--accent)]/60" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-[var(--accent)]/60" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 rounded-br-md border-b-2 border-r-2 border-[var(--accent)]/60" aria-hidden="true" />

                <div
                  className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--accent-text)]"
                  aria-hidden="true"
                >
                  <Upload className="h-5 w-5" strokeWidth={2} />
                </div>
                <p className="font-display text-sm font-semibold text-[var(--ink)]">
                  Drop a PDF, .txt file, or photos together
                </p>
                <p className="mt-1 max-w-xs text-xs text-[var(--ink-muted)]">
                  Attach up to 1 PDF (4.3 MB max) and 3 photos (4 MB each) in one pass.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                >
                  Choose Files
                </button>
              </div>
            ) : (
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col gap-2.5 rounded-2xl border p-3 transition-colors ${
                  isDragging
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border)] bg-[var(--canvas)]'
                }`}
              >
                {/* Live Combined Size Meter */}
                <div className="flex flex-col gap-1.5 pb-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--ink-secondary)]">
                      {attachedSummary}
                    </span>
                    <span
                      className={`font-mono-nums font-medium ${
                        usagePct >= 90 ? 'text-[var(--danger)]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {formatFileSize(combinedBytes)} / 16 MB
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        usagePct >= 90 ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'
                      }`}
                      style={{ width: `${usagePct}%` }}
                    />
                  </div>
                </div>

                {/* Attached PDF Row */}
                {pdf && (
                  <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--ink)]">
                          {pdf.fileName || 'document.pdf'}
                        </p>
                        <p className="font-mono-nums text-[11px] text-[var(--ink-muted)]">
                          PDF
                          {typeof pdf.sizeBytes === 'number'
                            ? ` · ${formatFileSize(pdf.sizeBytes)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onPdfClear}
                      aria-label={`Remove PDF ${pdf.fileName || 'document'}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Attached Image Thumbnails */}
                {images.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {images.map((item) => (
                      <div
                        key={item.id}
                        className="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--surface-subtle)]">
                          {/* Data URL preview from validated local FileReader */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.previewUrl}
                            alt={item.payload.fileName || 'Attached photo'}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => onImageRemove(item.id)}
                          aria-label={`Remove photo ${item.payload.fileName || 'image'}`}
                          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-elevated)]/95 text-[var(--ink)] shadow-xs hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <p className="truncate px-2 py-1 font-mono-nums text-[10px] text-[var(--ink-muted)]">
                          {typeof item.payload.sizeBytes === 'number'
                            ? formatFileSize(item.payload.sizeBytes)
                            : 'Photo'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {canAddMoreFiles && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/70 px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {!pdf && images.length < MAX_IMAGES_COUNT
                        ? 'Add PDF, .txt, or photo'
                        : !pdf
                        ? 'Add a PDF or .txt file'
                        : `Add photo (${images.length}/${MAX_IMAGES_COUNT})`}
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="photo-context-input"
                className="text-xs font-medium text-[var(--ink-secondary)]"
              >
                Extra notes or focus instruction
              </label>
              <input
                id="photo-context-input"
                type="text"
                value={notes}
                onChange={(event) => {
                  onNotesChange(event.target.value);
                  if (validationError) onValidationError(null);
                }}
                placeholder="e.g., Combine slides with margin notes"
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-colors focus:border-[var(--accent)] focus:shadow-[0_0_0_3px_var(--accent-ring)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Custom Kit Controls: Flashcards Count, Quiz Count & Math Mode */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/70 p-2.5">
          {/* Flashcards Row */}
          <div className="flex items-center justify-between gap-2">
            <span className="shrink-0 text-[11.5px] font-semibold text-[var(--ink-secondary)]">
              Flashcards
            </span>
            <div
              role="radiogroup"
              aria-label="Flashcard count"
              className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
            >
              {FLASHCARD_COUNTS.map((count) => {
                const selected = flashcardCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isLoading}
                    onClick={() => onFlashcardCountChange(count)}
                    className={`font-mono-nums relative min-h-[28px] min-w-[34px] rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-60 sm:min-w-[38px] ${
                      selected
                        ? 'text-[var(--ink)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="flashcard-count-pill"
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                        className="absolute inset-0 rounded-md bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/35"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quiz & Math Mode Row */}
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-2">
            <span className="shrink-0 text-[11.5px] font-semibold text-[var(--ink-secondary)]">
              Quiz Qs
            </span>
            <div
              role="radiogroup"
              aria-label="Quiz question count"
              className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
            >
              {QUIZ_COUNTS.map((count) => {
                const selected = quizCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isLoading}
                    onClick={() => onQuizCountChange(count)}
                    className={`font-mono-nums relative min-h-[28px] min-w-[34px] rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-60 sm:min-w-[38px] ${
                      selected
                        ? 'text-[var(--ink)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="quiz-count-pill"
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                        className="absolute inset-0 rounded-md bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/35"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Reasoning, Math Mode & Live Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/70 p-2 sm:flex-nowrap sm:p-2.5">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <span
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-secondary)] sm:flex"
              aria-hidden="true"
            >
              <Brain className="h-3.5 w-3.5" />
            </span>
            <div
              role="radiogroup"
              aria-label="Thinking depth"
              className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
            >
              {THINKING_OPTIONS.map((opt) => {
                const selected = thinkingChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    title={opt.hint}
                    disabled={isLoading}
                    onClick={() => onThinkingChoiceChange(opt.id)}
                    className={`relative min-h-[30px] shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 sm:px-2.5 sm:text-[11.5px] ${
                      selected
                        ? 'text-[var(--ink)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="thinking-level-pill"
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                        className="absolute inset-0 rounded-md bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/35"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={mathMode}
              disabled={isLoading}
              onClick={() => onMathModeChange(!mathMode)}
              title="Render LaTeX equations cleanly with KaTeX for algebra, physics, and chemistry"
              className={`flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 sm:px-2.5 sm:text-[11.5px] ${
                mathMode
                  ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Math</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={useWebSearch}
              disabled={isLoading}
              onClick={() => onUseWebSearchChange(!useWebSearch)}
              title="Up to 1 Google Search query per kit (auto-falls back to your notes if search quota is reached)"
              className={`flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 sm:px-2.5 sm:text-[11.5px] ${
                useWebSearch
                  ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Search</span>
            </button>
          </div>
        </div>

        {/* Inline Validation */}
        {validationError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-3 text-xs font-medium text-[var(--danger)] sm:text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Primary Action Button */}
        <button
          type="button"
          onClick={onGenerate}
          disabled={isLoading}
          className="group flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-[var(--accent-ink)] shadow-[0_1px_0_rgba(255,255,255,0.2)_inset,0_6px_16px_-8px_rgba(146,64,14,0.55)] transition-all duration-150 hover:bg-[var(--accent-hover)] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-80"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Building Your Study Kit…</span>
            </>
          ) : (
            <>
              <span>Generate Study Kit</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </>
          )}
        </button>

        {mode === 'text' && (
          <p className="text-center text-[11px] text-[var(--ink-muted)]">
            Shortcut:{' '}
            <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
              Ctrl
            </kbd>{' '}
            +{' '}
            <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[10px]">
              Enter
            </kbd>
          </p>
        )}
      </div>
    </section>
  );
}
