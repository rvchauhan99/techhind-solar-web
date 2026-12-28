"use client";

import { useRef } from "react";
import { IconPaperclip, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { toastError } from "@/utils/toast";

/**
 * Pick files (images / PDF by default) before saving. With `single`, one file: picking again replaces it.
 *
 * @param {File[]} files - Files picked so far
 * @param {function(File[]): void} onChange
 * @param {number} [maxFiles] - How many files may be picked in total
 * @param {number} [maxMb] - Size limit per file
 * @param {string} [error] - Shown in place of helperText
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
  single = false,
  required = false,
  error = null,
  labelClassName = "mb-1 text-xs",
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
    if (single) {
      if (valid.length) onChange?.(valid.slice(0, 1));
      return;
    }
    const next = [...files, ...valid];
    if (next.length > maxFiles) toastError(`At most ${maxFiles} files`);
    onChange?.(next.slice(0, maxFiles));
  };

  return (
    <div>
      <Label className={cn("block", labelClassName)}>
        {label}
        {required ? <span className="ml-0.5 text-destructive">*</span> : null}
      </Label>
      <input
        ref={inputRef}
        type="file"
        multiple={!single}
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
          disabled={disabled || (!single && files.length >= maxFiles)}
          className={error ? "border-destructive" : undefined}
          onClick={() => inputRef.current?.click()}
        >
          <IconPaperclip size={14} /> {single ? (files.length ? "Replace file" : "Choose file") : "Choose files"}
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
      {error || helperText ? (
        <p className={cn("mt-1 text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error || helperText}</p>
      ) : null}
    </div>
  );
}
