"use client";

import { useEffect, useState } from "react";
import AutocompleteField from "@/components/common/AutocompleteField";
import Input from "@/components/common/Input";
import { Button } from "@/components/ui/button";
import * as hrmsService from "@/services/hrmsService";

const TYPING_PAUSE_MS = 400;

/** Search and open position. The step is chosen with the tabs above the list. */
export default function CandidateFilterPanel({ positionId, search, onSearch, onPosition }) {
  const [text, setText] = useState(search);

  useEffect(() => {
    const timer = setTimeout(() => text !== search && onSearch(text), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text, search, onSearch]);

  return (
    <div className="mb-2 flex flex-wrap items-end gap-2">
      <div className="w-full sm:w-72">
        <Input
          label="Search"
          name="candidate_search"
          type="search"
          placeholder="Name, position, mobile or email"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <div className="w-full sm:w-64">
        <AutocompleteField
          label="Open position"
          name="position_id"
          placeholder="All positions"
          asyncLoadOptions={(q) => hrmsService.searchHrmsPositions(q)}
          resolveOptionById={(id) => hrmsService.resolveHrmsPosition(id)}
          getOptionLabel={(o) => o?.label ?? ""}
          value={positionId || null}
          onChange={(_e, opt) => onPosition(opt?.id != null ? String(opt.id) : "")}
        />
      </div>
      {text || positionId ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setText("");
            onSearch("");
            onPosition("");
          }}
        >
          Clear
        </Button>
      ) : null}
    </div>
  );
}
