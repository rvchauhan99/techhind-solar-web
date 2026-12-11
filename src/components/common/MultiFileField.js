"use client";

import { useRef } from "react";
import { IconPaperclip, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { toastError } from "@/utils/toast";

/**
 * Pick several files (images / PDF by default) before saving.
 *
 * @param {File[]} files - Files picked so far
 * @param {function(File[]): void} onChange
 * @param {number} [maxFiles] - How many files may be picked in total
 * @param {number} [maxMb] - Size limit per file
 */
export default function MultiFileField({
  label = "Files",
  files = [],
  onChange,
  maxFiles = 5,
  maxMb = 5,
  accept = ".jpg,.jpeg,.png,.webp,.pdf",
  helperText = null,
  disabled = false,
}) {
  const inputRef = useRef(null);

  const handlePick = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = ""; // allow picking the same file again after removing it
    const extensions = accept.split(",").map((x) => x.trim().toLowerCase());
    const valid = [];
    for (const f of picked) {
      if (!extensions.some((x) => f.name.toLowerCase().endsWith(x))) {
        toastError(`${f.name}: file type not allowed`);
      } else if (f.size > maxMb * 1024 * 1024) {
        toastError(`${f.name}: must be ${maxMb} MB or smaller`);
      } else {
        valid.push(f);
      }
    }
    const next = [...files, ...valid];
    if (next.length > maxFiles) toastError(`At most ${maxFiles} files`);
    onChange?.(next.slice(0, maxFiles));
  };

  return (
    <div>
      <Label className="mb-1 block text-xs">{label}</Label>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={accept}
        className="hidden"
        onChange={handlePick}
        aria-label={label}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || files.length >= maxFiles}
          onClick={() => inputRef.current?.click()}
        >
          <IconPaperclip size={14} /> Choose files
        </Button>
        {files.map((f, i) => (
          <span
            key={`${f.name}-${f.size}-${i}`}
            className="inline-flex max-w-[220px] items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1 text-xs"
          >
            <span className="truncate">{f.name}</span>
            <button
              type="button"
              aria-label={`Remove ${f.name}`}
              disabled={disabled}
              onClick={() => onChange?.(files.filter((_, n) => n !== i))}
            >
              <IconX size={12} />
            </button>
          </span>
        ))}
      </div>
      {helperText ? <p className="mt-1 text-xs text-muted-foreground">{helperText}</p> : null}
    </div>
  );
}
