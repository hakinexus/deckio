'use client';

import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileText,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { SAMPLE_NOTES, type SampleNoteSet } from '@/lib/sample-notes';
import type { InputMode, UploadedImagePayload } from '@/lib/study-types';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_NOTES_LENGTH,
  countWords,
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
  selectedSampleId: SampleNoteSet['id'] | null;
  onLoadSample: (sample: SampleNoteSet) => void;
  onClearAll: () => void;
  onGenerate: () => void;
  isLoading: boolean;
  validationError: string | null;
  onValidationError: (msg: string | null) => void;
}

export default function InputPanel({
  mode,
  onModeChange,
  notes,
  onNotesChange,
  image,
  imagePreviewUrl,
  onImageSelected,
  onImageClear,
  selectedSampleId,
  onLoadSample,
  onClearAll,
  onGenerate,
  isLoading,
  validationError,
  onValidationError,
}: InputPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const wordCount = countWords(notes);
  const charCount = notes.length;

  function processImageFile(file: File) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      onValidationError('Please choose a PNG, JPG, or WebP image file.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onValidationError('Image must be smaller than 4 MB. Try cropping or compressing the photo.');
      return;
    }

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
          mimeType: file.type as UploadedImagePayload['mimeType'],
          fileName: file.name || 'notes-photo',
        },
        result
      );
    };
    reader.onerror = () => {
      onValidationError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
    event.target.value = '';
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      processImageFile(file);
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          onModeChange('image');
          processImageFile(file);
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

  function handleQuickSampleClick() {
    const nextSample =
      selectedSampleId === 'biology' ? SAMPLE_NOTES[1] : SAMPLE_NOTES[0];
    onLoadSample(nextSample);
  }

  return (
    <section
      aria-label="Study material input"
      onPaste={handlePaste}
      className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6"
    >
      {/* Mode Switcher */}
      <div className="flex flex-nowrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3.5">
        <div
          role="tablist"
          aria-label="Input method"
          className="inline-flex shrink-0 rounded-lg bg-[var(--surface-subtle)] p-1"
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
            className={`flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 sm:px-3 ${
              mode === 'text'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Paste Notes</span>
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
            className={`flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 sm:px-3 ${
              mode === 'image'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload Photo</span>
          </button>
        </div>

        {(notes.trim().length > 0 || image) && (
          <button
            type="button"
            onClick={onClearAll}
            disabled={isLoading}
            aria-label="Clear notes"
            className="flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Input Area */}
      <div className="mt-4 flex flex-1 flex-col gap-3.5">
        {mode === 'text' ? (
          <div className="flex flex-1 flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="class-notes-input"
                className="text-sm font-medium text-[var(--ink)]"
              >
                Your class notes
              </label>
              <span className="font-mono-nums text-xs text-[var(--ink-muted)]">
                {wordCount} words · {charCount.toLocaleString()}/{MAX_NOTES_LENGTH.toLocaleString()}
              </span>
            </div>

            <textarea
              id="class-notes-input"
              value={notes}
              onChange={(event) => {
                onNotesChange(event.target.value);
                if (validationError) onValidationError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Paste messy lecture notes, bullet fragments, formulas, or reading summaries here..."
              maxLength={MAX_NOTES_LENGTH}
              rows={9}
              className="min-h-[200px] w-full flex-1 resize-y rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-4 py-3 text-[15px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-colors duration-150 focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none sm:min-h-[240px]"
            />
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[var(--ink)]">
                Photo of notes or textbook page
              </span>
              <span className="text-xs text-[var(--ink-muted)]">
                PNG, JPG, WebP · Max 4 MB
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Choose an image of your class notes"
            />

            {!imagePreviewUrl ? (
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex min-h-[188px] flex-col items-center justify-center rounded-xl border border-dashed px-5 py-8 text-center transition-colors duration-150 ${
                  isDragging
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)] bg-[var(--canvas)]'
                }`}
              >
                <div
                  className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--accent-text)]"
                  aria-hidden="true"
                >
                  <Upload className="h-5 w-5" strokeWidth={2} />
                </div>
                <p className="text-sm font-medium text-[var(--ink)]">
                  Drop a photo here, or paste from clipboard
                </p>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  Clear lighting works best for handwritten notebooks and textbook pages.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 min-h-[40px] rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  Choose Image File
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--canvas)]">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-subtle)]">
                  {/* Data URL preview from validated local FileReader */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imagePreviewUrl}
                    alt={image?.fileName ? `Uploaded notes: ${image.fileName}` : 'Uploaded notes preview'}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-3.5 py-2.5">
                  <span className="truncate text-xs font-medium text-[var(--ink-secondary)]">
                    {image?.fileName || 'Uploaded page'}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-medium text-[var(--accent-text)] hover:underline"
                    >
                      Replace
                    </button>
                    <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onImageClear}
                      className="text-xs font-medium text-[var(--danger)] hover:underline"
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
                Optional focus note (e.g., &ldquo;Focus on the light-dependent reactions&rdquo;)
              </label>
              <input
                id="photo-context-input"
                type="text"
                value={notes}
                onChange={(event) => {
                  onNotesChange(event.target.value);
                  if (validationError) onValidationError(null);
                }}
                placeholder="Add a quick note for Gemini (optional)"
                className="min-h-[42px] w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--surface)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Quick Sample Notes Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleQuickSampleClick}
              disabled={isLoading}
              className="min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] transition-colors duration-150 hover:border-[var(--accent)] hover:text-[var(--accent-text)] disabled:opacity-50"
            >
              Try Sample Notes
            </button>

            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              {SAMPLE_NOTES.map((sample, idx) => (
                <span key={sample.id} className="inline-flex items-center gap-1.5">
                  {idx > 0 && <span aria-hidden="true">/</span>}
                  <button
                    type="button"
                    onClick={() => onLoadSample(sample)}
                    disabled={isLoading}
                    className={`underline-offset-4 transition-colors hover:text-[var(--ink)] hover:underline disabled:opacity-50 ${
                      selectedSampleId === sample.id && mode === 'text'
                        ? 'font-semibold text-[var(--accent-text)]'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {sample.label}
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Inline Validation Message */}
        {validationError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-3 text-sm text-[var(--danger)]"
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
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-75"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Building Your Study Kit…</span>
            </>
          ) : (
            <>
              <span>Generate Study Kit</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>

        {mode === 'text' && (
          <p className="text-center text-xs text-[var(--ink-muted)]">
            Tip: Press <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px]">Ctrl</kbd> + <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px]">Enter</kbd> to generate faster.
          </p>
        )}
      </div>
    </section>
  );
}
