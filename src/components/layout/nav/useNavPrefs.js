"use client";

import { useCallback, useEffect, useState } from "react";

const MAX_RECENTS = 6;

function read(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full / disabled: prefs are optional */
  }
}

/** Per-user menu preferences: pinned items, recent items (by module key), collapsed panel groups. */
export default function useNavPrefs(userId) {
  const uid = userId ?? "anon";
  const pinsKey = `solar-nav-pins:${uid}`;
  const recentsKey = `solar-nav-recents:${uid}`;
  const groupsKey = "solar-nav-groups";

  const [pins, setPins] = useState([]);
  const [recents, setRecents] = useState([]);
  const [collapsedGroups, setCollapsedGroups] = useState({});

  useEffect(() => {
    setPins(read(pinsKey, []));
    setRecents(read(recentsKey, []));
    setCollapsedGroups(read(groupsKey, {}));
  }, [pinsKey, recentsKey]);

  const togglePin = useCallback(
    (key) => {
      setPins((prev) => {
        const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
        write(pinsKey, next);
        return next;
      });
    },
    [pinsKey]
  );

  const pushRecent = useCallback(
    (key) => {
      setRecents((prev) => {
        if (prev[0] === key) return prev;
        const next = [key, ...prev.filter((k) => k !== key)].slice(0, MAX_RECENTS);
        write(recentsKey, next);
        return next;
      });
    },
    [recentsKey]
  );

  const toggleGroup = useCallback((groupKey) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [groupKey]: !prev[groupKey] };
      write(groupsKey, next);
      return next;
    });
  }, []);

  return { pins, recents, collapsedGroups, togglePin, pushRecent, toggleGroup };
}
