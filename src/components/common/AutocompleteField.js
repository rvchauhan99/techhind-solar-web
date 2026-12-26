"use client";

import { forwardRef, useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FIELD_HEIGHT_CLASS_SMALL, FIELD_TEXT_SMALL } from "@/utils/formConstants";
import mastersService from "@/services/mastersService";
import { IconX } from "@tabler/icons-react";

/**
 * AutocompleteField (shadcn-based). Same API: options, getOptionLabel, value, onChange(e, newValue), label, placeholder, error, helperText, multiple.
 * When asyncLoadOptions is provided, runs in async mode: debounced API fetch, loading/error/empty states, selected-option cache.
 */
const AutocompleteField = forwardRef(function AutocompleteField(
  {
    options = [],
    getOptionLabel = (opt) => (typeof opt === "string" ? opt : opt?.label ?? String(opt)),
    value,
    onChange,
    label,
    placeholder = "Select...",
    error = false,
    helperText = null,
    fullWidth = true,
    size = "small",
    multiple = false,
    disabled = false,
    loading: externalLoading = false,
    required = false,
    className,
    // Async/API-backed mode
    asyncLoadOptions,
    asyncDefaultOptions = [],
    asyncDebounceMs = 300,
    resolveOptionById,
    referenceModel,
    usePortal = false,
    /** "bottom" = list below input (default), "top" = list above input */
    dropdownPlacement = "bottom",
    variant = "default", // ["default", "minimal"]
    clearable = true,
    ...otherProps
  },
  ref
) {
  const [open, setOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  /** Once true, input shows the typed query; until then an open field keeps showing the selected label. */
  const [isSearching, setIsSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const dropdownRef = useRef(null);
  const [dropdownStyle, setDropdownStyle] = useState({});

  const isAsyncMode = Boolean(asyncLoadOptions);
  const resolveById = resolveOptionById ?? (referenceModel ? (id) => mastersService.getReferenceOptionById(referenceModel, id) : null);
  const resolveByIdRef = useRef(resolveById);
  resolveByIdRef.current = resolveById;
  const asyncLoadOptionsRef = useRef(asyncLoadOptions);
  asyncLoadOptionsRef.current = asyncLoadOptions;
  const [asyncOptions, setAsyncOptions] = useState(asyncDefaultOptions);
  const [asyncLoading, setAsyncLoading] = useState(false);
  const [asyncError, setAsyncError] = useState(null);
  const [defaultResolving, setDefaultResolving] = useState(false);
  const debounceTimeoutRef = useRef(null);
  const loadingDelayRef = useRef(null);
  const initialOptionsLoadedRef = useRef(false);
  const defaultResolveValueIdRef = useRef(null); // valueId we last attempted to resolve (so we only pre-load once per value)
  const selectedOptionCacheRef = useRef(null);
  const openRef = useRef(open);
  const inputValueRef = useRef(inputValue);

  // Normalize value to a primitive id when it's an object (e.g. { id: 123 }) to avoid "[object Object]" and match options correctly
  const valueId =
    value == null
      ? null
      : multiple
        ? value
        : typeof value === "object" && value !== null
          ? value?.id ?? value?.value
          : value;

  const safeOptions = Array.isArray(options) ? options : [];
  const safeAsyncOptions = Array.isArray(asyncOptions) ? asyncOptions : [];
  const displayOptions = isAsyncMode ? safeAsyncOptions : safeOptions;
  const filterOptions = isAsyncMode
    ? displayOptions
    : safeOptions.filter((opt) => {
        const q = String(inputValue).toLowerCase();
        if (!q) return true;
        const lbl = String(getOptionLabel(opt)).toLowerCase();
        if (lbl.includes(q)) return true;
        if (opt && typeof opt === "object" && opt.model_number != null && String(opt.model_number).trim() !== "") {
          return String(opt.model_number).toLowerCase().includes(q);
        }
        return false;
      });

  // Reset active index when list changes or opens
  useEffect(() => {
    setActiveIndex(-1);
  }, [filterOptions.length, open]);

  // Keep selected option cache in sync when value or options change
  useEffect(() => {
    if (value == null) {
      selectedOptionCacheRef.current = null;
      return;
    }
    if (multiple) return;
    const id = valueId;
    const found =
      safeOptions.find((o) => (o?.id ?? o?.value) == id) ??
      safeAsyncOptions.find((o) => (o?.id ?? o?.value) == id);
    if (found) {
      selectedOptionCacheRef.current = found;
    } else if (
      !selectedOptionCacheRef.current ||
      (selectedOptionCacheRef.current?.id ?? selectedOptionCacheRef.current?.value) != id
    ) {
      // Fallback cache: use primitive id so label is never "[object Object]"
      selectedOptionCacheRef.current = { id: id, value: id, label: id != null ? String(id) : "" };
    }
  }, [value, valueId, safeOptions, safeAsyncOptions, multiple]);

  // Reset resolve ref when value is cleared so we can resolve again if the same id is set later
  useEffect(() => {
    if (valueId == null) defaultResolveValueIdRef.current = null;
  }, [valueId]);

  // Pre-load default options when we have a selected value (valueId) but no options yet, so we can show the display label instead of the id.
  // Use resolveByIdRef so parent re-renders (new function ref) don't cancel the in-flight request.
  useEffect(() => {
    if (!isAsyncMode || valueId == null || multiple) return;
    const found = asyncOptions.find((o) => (o?.id ?? o?.value) == valueId);
    if (found) return;
    if (defaultResolveValueIdRef.current === valueId) return; // already attempted for this value
    defaultResolveValueIdRef.current = valueId;
    setDefaultResolving(true);
    let cancelled = false;
    const resolver = resolveByIdRef.current;
    const loader = asyncLoadOptionsRef.current;
    (async () => {
      try {
        if (resolver) {
          const option = await resolver(valueId);
          if (cancelled) return;
          if (option != null) {
            selectedOptionCacheRef.current = option;
            setAsyncOptions((prev) => {
              const has = prev.some((o) => (o?.id ?? o?.value) == valueId);
              if (has) return prev;
              return [...prev, option];
            });
          }
          return;
        }
        if (!loader) return;
        const loaded = await loader("");
        if (cancelled) return;
        const list = Array.isArray(loaded) ? loaded : [];
        setAsyncOptions((prev) => {
          const hasValue = list.some((o) => (o?.id ?? o?.value) == valueId);
          if (hasValue || list.length > 0) return list;
          return prev;
        });
      } catch {
        // ignore; label will stay as id
      } finally {
        if (!cancelled) setDefaultResolving(false);
      }
    })();
    return () => {
      cancelled = true;
      defaultResolveValueIdRef.current = null;
      setDefaultResolving(false);
    };
  }, [isAsyncMode, valueId, multiple]);

  const displayValue =
    value != null
      ? multiple
        ? (Array.isArray(value) ? value : []).map(getOptionLabel).join(", ")
        : (typeof value === "object" && value !== null && (value?.name ?? value?.label ?? value?.username ?? value?.product_name ?? value?.source_name) != null
            ? getOptionLabel(value)
            : getOptionLabel(
                safeOptions.find((o) => (o?.id ?? o?.value) == valueId) ??
                  safeAsyncOptions.find((o) => (o?.id ?? o?.value) == valueId) ??
                  selectedOptionCacheRef.current
              ))
      : "";

  const loadAsyncOptions = useCallback(
    async (inputVal) => {
      if (!asyncLoadOptions) return;
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
      }
      setAsyncError(null);
      if (loadingDelayRef.current) {
        clearTimeout(loadingDelayRef.current);
        loadingDelayRef.current = null;
      }
      loadingDelayRef.current = setTimeout(() => {
        setAsyncLoading(true);
        loadingDelayRef.current = null;
      }, asyncDebounceMs / 2);

      debounceTimeoutRef.current = setTimeout(async () => {
        if (loadingDelayRef.current) {
          clearTimeout(loadingDelayRef.current);
          loadingDelayRef.current = null;
        }
        try {
          if (!openRef.current) {
            setAsyncLoading(false);
            return;
          }
          setAsyncLoading(true);
          const loaded = await asyncLoadOptions(inputVal);
          if (openRef.current && inputValueRef.current === inputVal) {
            setAsyncOptions(Array.isArray(loaded) ? loaded : []);
            const id = value != null && typeof value === "object" && value !== null ? value?.id ?? value?.value : value;
            if (id != null) {
              const found = (Array.isArray(loaded) ? loaded : []).find(
                (o) => (o?.id ?? o?.value) == id
              );
              if (found) selectedOptionCacheRef.current = found;
            }
          }
        } catch (err) {
          if (openRef.current) {
            setAsyncError(err?.message ?? "Failed to load options");
          }
        } finally {
          setAsyncLoading(false);
          debounceTimeoutRef.current = null;
        }
      }, asyncDebounceMs);
    },
    [asyncLoadOptions, asyncDebounceMs, value]
  );

  useEffect(() => {
    if (isAsyncMode && open && !initialOptionsLoadedRef.current) {
      if (asyncDefaultOptions?.length > 0) {
        setAsyncOptions(asyncDefaultOptions);
        initialOptionsLoadedRef.current = true;
      } else {
        loadAsyncOptions("");
        initialOptionsLoadedRef.current = true;
      }
    }
  }, [open, isAsyncMode, asyncDefaultOptions, loadAsyncOptions]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    inputValueRef.current = inputValue;
  }, [inputValue]);

  useEffect(() => {
    if (!isAsyncMode || !open) {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
      }
      if (loadingDelayRef.current) {
        clearTimeout(loadingDelayRef.current);
        loadingDelayRef.current = null;
      }
      setAsyncLoading(false);
      return;
    }
    loadAsyncOptions(inputValue);
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
      }
      if (loadingDelayRef.current) {
        clearTimeout(loadingDelayRef.current);
        loadingDelayRef.current = null;
      }
      setAsyncLoading(false);
    };
  }, [inputValue, isAsyncMode, open, loadAsyncOptions]);

  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
      if (loadingDelayRef.current) clearTimeout(loadingDelayRef.current);
    };
  }, []);

  // Compute dropdown position for portal (fixed positioning)
  const updateDropdownPosition = useCallback(() => {
    if (!usePortal || !containerRef.current || !open) return;
    const rect = containerRef.current.getBoundingClientRect();
    const isTop = dropdownPlacement === "top";
    setDropdownStyle({
      position: "fixed",
      left: rect.left,
      ...(isTop
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
      width: rect.width,
      minWidth: rect.width,
      zIndex: 9999,
      pointerEvents: "auto",
      maxHeight: isTop ? rect.top - 8 : undefined,
    });
  }, [usePortal, open, dropdownPlacement]);

  useEffect(() => {
    if (!usePortal || !open) return;
    updateDropdownPosition();
    const el = containerRef.current;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateDropdownPosition) : null;
    if (ro && el) ro.observe(el);
    const handleScrollOrResize = () => updateDropdownPosition();
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      if (ro && el) ro.unobserve(el);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [usePortal, open, dropdownPlacement, updateDropdownPosition]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      const inContainer = containerRef.current?.contains(e.target);
      const inDropdown = usePortal ? dropdownRef.current?.contains(e.target) : false;
      if (!inContainer && !inDropdown) {
        setInputValue("");
        setIsSearching(false);
        setOpen(false);
        if (isAsyncMode) initialOptionsLoadedRef.current = false;
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, isAsyncMode, usePortal]);

  const handleSelect = (option) => {
    if (!option) return;
    selectedOptionCacheRef.current = option;
    if (multiple) {
      const arr = Array.isArray(value) ? [...value] : [];
      const optVal = option?.id ?? option?.value;
      const idx = arr.findIndex((v) => (v?.id ?? v?.value ?? v) === optVal);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(option);
      onChange?.({ target: { value: null } }, arr);
    } else {
      onChange?.({ target: { value: null } }, option);
      setInputValue("");
      setIsSearching(false);
      setOpen(false);
      if (isAsyncMode) initialOptionsLoadedRef.current = false;
    }
  };

  /** When open with a selection, first printable/Backspace starts search without appending to the label. */
  const beginSearchFromKey = (e) => {
    if (multiple || isSearching || !displayValue) return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.key.length === 1) {
      e.preventDefault();
      setIsSearching(true);
      setInputValue(e.key);
      setOpen(true);
      return true;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      setIsSearching(true);
      setInputValue("");
      setOpen(true);
      return true;
    }
    return false;
  };

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev + 1 >= filterOptions.length ? 0 : prev + 1));
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev <= 0 ? filterOptions.length - 1 : prev - 1));
      }
    } else if (e.key === "Enter") {
      if (open) {
        e.preventDefault();
        if (activeIndex >= 0 && activeIndex < filterOptions.length) {
          handleSelect(filterOptions[activeIndex]);
        }
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setInputValue("");
      setIsSearching(false);
    }
  };

  const isLoading = externalLoading || asyncLoading;

  const renderOptionsList = ({ portal = false } = {}) => (
    <ul
      ref={portal ? dropdownRef : undefined}
      className={cn(
        "max-h-48 overflow-auto rounded-md border border-border bg-popover py-1 shadow-md",
        !portal &&
          cn(
            "z-50 absolute left-0 right-0",
            dropdownPlacement === "top" ? "bottom-full mb-1" : "mt-1 top-full"
          )
      )}
      style={portal ? dropdownStyle : undefined}
    >
      {isLoading && (
        <li className="px-3 py-2 flex items-center justify-center">
          <span className="animate-spin size-4 border-2 border-primary border-t-transparent rounded-full" />
        </li>
      )}
      {!isLoading && asyncError && (
        <li className="px-3 py-2 text-sm text-destructive">{asyncError}</li>
      )}
      {!isLoading &&
        !asyncError &&
        filterOptions.map((opt, i) => (
          <li
            key={i}
            role="option"
            className={cn(
              "cursor-pointer px-3 py-2 text-sm transition-colors",
              i === activeIndex
                ? "bg-primary text-primary-foreground"
                : "hover:bg-primary hover:text-primary-foreground"
            )}
            onMouseDown={(e) => {
              e.preventDefault();
              handleSelect(opt);
            }}
          >
            {getOptionLabel(opt)}
          </li>
        ))}
    </ul>
  );

  if (multiple) {
    const selected = Array.isArray(value) ? value : [];
    return (
      <div
        className={cn("relative w-full", fullWidth ? "max-w-full" : "max-w-md")}
        ref={containerRef}
      >
        {label && (
          <Label className="mb-1.5 block text-sm font-medium">
            {label}
            {required && <span className="text-destructive ml-0.5">*</span>}
          </Label>
        )}
        <div
          className={cn(
            "flex items-center rounded-lg border border-input bg-background px-2 py-1 min-h-10",
            error && "border-destructive"
          )}
        >
          <div className="flex flex-wrap gap-1 flex-1 min-w-0">
            {selected.map((opt, i) => {
              const chipLabel = getOptionLabel(opt);
              return (
                <Badge
                  key={i}
                  variant="secondary"
                  className="cursor-pointer inline-flex items-center max-w-[140px] px-1.5 py-0 text-[10px] font-medium"
                  title={chipLabel}
                  onClick={() => handleSelect(opt)}
                >
                  <span className="truncate">{chipLabel}</span>
                  <span className="ml-0.5 shrink-0">×</span>
                </Badge>
              );
            })}
            <input
              ref={ref}
              type="text"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={handleKeyDown}
              placeholder={selected.length === 0 ? placeholder : ""}
              disabled={disabled}
              autoComplete="off"
              className="flex-1 min-w-[80px] border-0 bg-transparent outline-none text-sm"
            />
          </div>
          {clearable && !disabled && selected.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange?.({ target: { value: null } }, []);
              }}
              className="ml-1 shrink-0 text-muted-foreground hover:text-destructive"
              aria-label="Clear selection"
              title="Clear selection"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {error && helperText && (
          <p className="mt-1 text-xs text-destructive">{helperText}</p>
        )}
        {!error && helperText && (
          <p className="mt-1 text-xs text-muted-foreground">{helperText}</p>
        )}
        {open &&
          (usePortal && typeof document !== "undefined"
            ? createPortal(renderOptionsList({ portal: true }), document.body)
            : renderOptionsList({ portal: false }))}
      </div>
    );
  }

  return (
    <div className={cn("relative w-full", fullWidth ? "max-w-full" : "max-w-md")} ref={containerRef}>
      {label && (
        <Label className="mb-1.5 block text-sm font-medium">
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </Label>
      )}
      <div className="relative">
        <Input
          ref={ref}
          value={
            defaultResolving && !open
              ? ""
              : open && isSearching
                ? inputValue
                : displayValue
          }
          onChange={(e) => {
            setIsSearching(true);
            setInputValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onMouseDown={() => {
            // Allow opening dropdown by click when field has a value (so user can change selection)
            if (valueId != null && !open && !isSearching) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (beginSearchFromKey(e)) return;
            handleKeyDown(e);
          }}
          placeholder={defaultResolving ? "" : placeholder}
          disabled={disabled}
          autoComplete="off"
          className={cn(
            size === "small" && `${FIELD_HEIGHT_CLASS_SMALL} ${FIELD_TEXT_SMALL}`,
            variant === "minimal" && "border-none shadow-none bg-transparent p-0 h-auto focus-visible:ring-0",
            error && "border-destructive",
            className
          )}
          {...otherProps}
        />
        {clearable && !disabled && !multiple && !defaultResolving && displayValue && (
          <button
            type="button"
            className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              setInputValue("");
              setIsSearching(false);
              setOpen(false);
              selectedOptionCacheRef.current = null;
              if (isAsyncMode) {
                setAsyncOptions([]);
                setAsyncError(null);
                initialOptionsLoadedRef.current = false;
              }
              onChange?.({ target: { value: null } }, null);
            }}
            aria-label="Clear selection"
            title="Clear selection"
          >
            <IconX className="h-3.5 w-3.5" />
          </button>
        )}
        {defaultResolving && !open && (
          <div className="absolute inset-y-0 left-0 flex items-center px-3 pointer-events-none">
            <div className="h-3.5 w-24 rounded bg-muted animate-pulse" />
          </div>
        )}
      </div>
      {error && helperText && (
        <p className="mt-1 text-xs text-destructive">{helperText}</p>
      )}
      {open &&
        (usePortal && typeof document !== "undefined" ? (
          createPortal(
            <ul
              ref={dropdownRef}
              className="max-h-48 overflow-auto rounded-md border border-border bg-popover py-1 shadow-md"
              style={dropdownStyle}
            >
              {isLoading && (
                <li className="px-3 py-2 flex items-center justify-center">
                  <span className="animate-spin size-4 border-2 border-primary border-t-transparent rounded-full" />
                </li>
              )}
              {!isLoading && asyncError && (
                <li className="px-3 py-2 text-sm text-destructive">{asyncError}</li>
              )}
              {!isLoading &&
                !asyncError &&
                filterOptions.map((opt, i) => (
                  <li
                    key={i}
                    role="option"
                    className={cn(
                      "cursor-pointer px-3 py-2 text-sm transition-colors",
                      (i === activeIndex) 
                        ? "bg-primary text-primary-foreground" 
                        : "hover:bg-primary hover:text-primary-foreground"
                    )}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(opt);
                    }}
                  >
                    {getOptionLabel(opt)}
                  </li>
                ))}
            </ul>,
            document.body
          )
        ) : (
          <ul
            className={cn(
              "max-h-48 overflow-auto rounded-md border border-border bg-popover py-1 shadow-md z-50 absolute left-0 right-0",
              dropdownPlacement === "top"
                ? "bottom-full mb-1"
                : "mt-1 top-full"
            )}
          >
            {isLoading && (
              <li className="px-3 py-2 flex items-center justify-center">
                <span className="animate-spin size-4 border-2 border-primary border-t-transparent rounded-full" />
              </li>
            )}
            {!isLoading && asyncError && (
              <li className="px-3 py-2 text-sm text-destructive">{asyncError}</li>
            )}
            {!isLoading &&
              !asyncError &&
              filterOptions.map((opt, i) => (
                <li
                  key={i}
                  role="option"
                  className={cn(
                    "cursor-pointer px-3 py-2 text-sm transition-colors",
                    (i === activeIndex) 
                      ? "bg-primary text-primary-foreground" 
                      : "hover:bg-primary hover:text-primary-foreground"
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(opt);
                  }}
                  onClick={() => handleSelect(opt)}
                >
                  {getOptionLabel(opt)}
                </li>
              ))}
          </ul>
        ))}
    </div>
  );
});

AutocompleteField.displayName = "AutocompleteField";

export default AutocompleteField;
