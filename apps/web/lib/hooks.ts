"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

export function useLoad<T>(path: string, refreshMs = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");

  const latest = useRef(path);
  latest.current = path;

  const reload = useCallback(
    () =>
      api<T>(path)
        .then((value) => {
          if (latest.current !== path) return;
          setData(value);
          setError("");
        })
        .catch((e: Error) => {
          if (latest.current === path) setError(e.message);
        }),
    [path],
  );

  useEffect(() => {
    reload();
    if (!refreshMs) return;
    const timer = setInterval(reload, refreshMs);
    return () => clearInterval(timer);
  }, [reload, refreshMs]);

  return { data, error, reload };
}

// Chạy một thao tác ghi, giữ trạng thái bận và lỗi
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Có lỗi xảy ra");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}

export const send = (path: string, method: string, body?: object) =>
  api(path, { method, body: body && JSON.stringify(body) });
