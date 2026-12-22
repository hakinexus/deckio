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
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  InputMode,
  ThinkingChoice,
  UploadedImagePayload,
  UploadedPdfPayload,
} from '@/lib/study-types';
import {
  MAX_IMAGE_BYTES,
  MAX_NOTES_LENGTH,
  MAX_PDF_BYTES,
  MAX_TXT_BYTES,
  classifyUploadFile,
  countWords,
  estimateReadMinutes,
  formatFileSize,
  validateTextFileContent,
} from '@/lib/study-utils';

interface InputPanelProps {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  image: UploadedImagePayload | null;
  imagePreviewUrl: string | null;
  onImageSelected: (payload: UploadedImagePayload, previewUrl: string) => void;
  onImageClear: () => void;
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
  image,
  imagePreviewUrl,
  onImageSelected,
  onImageClear,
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
  textareaRef,
}: InputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [ruledLines, setRuledLines] = useState(false);

  const wordCount = countWords(notes);
  const charCount = notes.length;
  const readMins = estimateReadMinutes(notes);
  const hasAnyInput = notes.trim().length > 0 || Boolean(image) || Boolean(pdf);

  function processUploadedFile(file: File) {
    const kind = classifyUploadFile(file);

    if (kind === 'unsupported') {
      onValidationError('Please choose a PDF (.pdf), text file (.txt), or PNG/JPG/WebP photo.');
      return;
    }

    if (kind === 'text') {
      if (file.size > MAX_TXT_BYTES) {
        onValidationError('Text file must be smaller than 2 MB.');
        return;
      }
      file
        .text()
        .then((raw) => {
          const check = validateTextFileContent(raw);
          if (!check.valid) {
            onValidationError(check.error);
            return;
          }
          onValidationError(null);
          onTextFileLoaded(check.value, file.name || 'notes.txt');
        })
        .catch(() => {
          onValidationError('Could not read the selected .txt file.');
        });
      return;
    }

    if (kind === 'pdf') {
      if (file.size > MAX_PDF_BYTES) {
        onValidationError(
          'PDF must be smaller than 10 MB. Try compressing it or splitting into fewer pages.'
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result !== 'string') {
          onValidationError('Could not read the selected PDF file.');
          return;
        }
        const commaIndex = result.indexOf(',');
        if (commaIndex === -1) {
          onValidationError('Could not parse the selected PDF file.');
          return;
        }
        const base64 = result.slice(commaIndex + 1).trim();
        if (!base64.startsWith('JVBERi0')) {
          onValidationError('This file does not appear to be a valid PDF document.');
          return;
        }
        onValidationError(null);
        onPdfSelected({
          base64,
          mimeType: 'application/pdf',
          fileName: file.name || 'document.pdf',
          sizeBytes: file.size,
        });
        onModeChange('image');
      };
      reader.onerror = () => {
        onValidationError('Could not read the selected PDF file.');
      };
      reader.readAsDataURL(file);
      return;
    }

    // Image branch
    if (file.size > MAX_IMAGE_BYTES) {
      onValidationError('Image must be smaller than 4 MB. Try cropping or compressing the photo.');
      return;
    }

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
        onValidationError('Could not read the selected image file.');
        return;
      }
      const commaIndex = result.indexOf(',');
      if (commaIndex === -1) {
        onValidationError('Could not parse the selected image file.');
        return;
      }
      const base64 = result.slice(commaIndex + 1);
      onValidationError(null);
      onImageSelected(
        {
          base64,
          mimeType,
          fileName: file.name || 'notes-photo',
        },
        result
      );
      onModeChange('image');
    };
    reader.onerror = () => {
      onValidationError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) processUploadedFile(file);
    event.target.value = '';
  }

  function handleDrop(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) processUploadedFile(file);
  }

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith('image/') || item.type === 'application/pdf') {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          processUploadedFile(file);
          return;
        }
      }
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !isLoading) {
      event.preventDefault();
      onGenerate();
    }
  }

  const hasAttachment = Boolean(pdf || imagePreviewUrl);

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
      {/* Hidden shared file input for PDF, TXT, and Images */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,application/pdf,.pdf,text/plain,.txt"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Choose a PDF, text file, or photo of your class notes"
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
            <span className="relative z-10">Upload File</span>
          </button>
        </div>

        {hasAnyInput && (
          <button
            type="button"
            onClick={onClearAll}
            disabled={isLoading}
            aria-label="Clear notes"
            className="flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--danger)] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Main Editor / File Dropzone */}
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
              placeholder="Paste messy lecture notes, bullet fragments, formulas, or drop a .txt / .pdf file..."
              maxLength={MAX_NOTES_LENGTH}
              rows={11}
              className={`min-h-[248px] w-full resize-y rounded-2xl border border-[var(--border)] bg-[var(--canvas)] px-4 py-3.5 text-[14.5px] text-[var(--ink)] placeholder:text-[var(--ink-muted)]/85 transition-all duration-150 focus:border-[var(--accent)] focus:bg-[var(--surface-elevated)] focus:shadow-[0_0_0_3px_var(--accent-ring)] focus:outline-none sm:min-h-[288px] ${
                ruledLines ? 'notebook-lines' : 'leading-relaxed'
              }`}
            />

            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
              <span className="truncate">Tip: Drop a .pdf, .txt, or photo anytime</span>
              <span className="font-mono-nums shrink-0">
                {charCount.toLocaleString()}/{MAX_NOTES_LENGTH.toLocaleString()}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                Upload PDF, TXT, or photo
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                <span className="sm:hidden">PDF · TXT · Image</span>
                <span className="hidden sm:inline">PDF 10 MB · TXT · Photo 4 MB</span>
              </span>
            </div>

            {!hasAttachment ? (
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`relative flex min-h-[248px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed px-5 py-8 text-center transition-colors duration-150 sm:min-h-[268px] ${
                  isDragging
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)] bg-[var(--canvas)] hover:border-[var(--accent)]/60'
                }`}
              >
                {/* Viewfinder corners */}
                <span className="pointer-events-none absolute left-3 top-3 h-4 w-4 rounded-tl-md border-l-2 border-t-2 border-[var(--accent)]/60" aria-hidden="true" />
                <span className="pointer-events-none absolute right-3 top-3 h-4 w-4 rounded-tr-md border-r-2 border-t-2 border-[var(--accent)]/60" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-[var(--accent)]/60" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 rounded-br-md border-b-2 border-r-2 border-[var(--accent)]/60" aria-hidden="true" />

                <div
                  className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--accent-text)]"
                  aria-hidden="true"
                >
                  <Upload className="h-5 w-5" strokeWidth={2} />
                </div>
                <p className="font-display text-sm font-semibold text-[var(--ink)]">
                  Drop a PDF, .txt file, or photo here
                </p>
                <p className="mt-1 max-w-xs text-xs text-[var(--ink-muted)]">
                  Lecture slides, PDF handouts, plain text notes, and handwritten pages all work cleanly.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                >
                  Choose File
                </button>
              </div>
            ) : pdf ? (
              <div className="flex min-h-[248px] flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--canvas)] sm:min-h-[268px]">
                <div className="flex flex-1 flex-col items-center justify-center px-5 py-8 text-center">
                  <div className="mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent-text)] shadow-xs">
                    <FileText className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <p className="max-w-full truncate font-display text-sm font-semibold text-[var(--ink)]">
                    {pdf.fileName || 'Uploaded document.pdf'}
                  </p>
                  <p className="font-mono-nums mt-1 text-xs text-[var(--ink-muted)]">
                    PDF document
                    {typeof pdf.sizeBytes === 'number'
                      ? ` · ${formatFileSize(pdf.sizeBytes)}`
                      : ''}
                  </p>
                  <p className="mt-3 max-w-xs text-xs leading-relaxed text-[var(--ink-secondary)]">
                    Ready to read natively with Gemini 4 Helium. Add an optional focus note below if you only want specific chapters or topics.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[var(--surface)]/70 px-3.5 py-2.5">
                  <span className="truncate text-xs font-medium text-[var(--ink-secondary)]">
                    {pdf.fileName || 'document.pdf'}
                  </span>
                  <div className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[var(--accent-text)] hover:underline"
                    >
                      Replace
                    </button>
                    <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onPdfClear}
                      className="text-[var(--danger)] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--canvas)]">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-subtle)]">
                  {/* Data URL preview from validated local FileReader */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imagePreviewUrl ?? ''}
                    alt={image?.fileName ? `Uploaded notes: ${image.fileName}` : 'Uploaded notes preview'}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-3.5 py-2.5">
                  <span className="truncate text-xs font-medium text-[var(--ink-secondary)]">
                    {image?.fileName || 'Uploaded page'}
                  </span>
                  <div className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[var(--accent-text)] hover:underline"
                    >
                      Replace
                    </button>
                    <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onImageClear}
                      className="text-[var(--danger)] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="photo-context-input"
                className="text-xs font-medium text-[var(--ink-secondary)]"
              >
                Optional focus note
              </label>
              <input
                id="photo-context-input"
                type="text"
                value={notes}
                onChange={(event) => {
                  onNotesChange(event.target.value);
                  if (validationError) onValidationError(null);
                }}
                placeholder={
                  pdf
                    ? 'e.g., Focus on Chapter 4 definitions'
                    : 'e.g., Focus on equations and labels'
                }
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-colors focus:border-[var(--accent)] focus:shadow-[0_0_0_3px_var(--accent-ring)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Reasoning & Live Search Controls */}
        <div className="flex flex-nowrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/70 p-2 sm:p-2.5">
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

          <button
            type="button"
            role="switch"
            aria-checked={useWebSearch}
            disabled={isLoading}
            onClick={() => onUseWebSearchChange(!useWebSearch)}
            title="Up to 1 Google Search query per kit (auto-falls back to your notes if search quota is reached)"
            className={`flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-60 sm:text-[11.5px] ${
              useWebSearch
                ? 'border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live Search</span>
          </button>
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
