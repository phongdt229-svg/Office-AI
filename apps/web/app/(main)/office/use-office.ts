import { useEffect, useRef, useState } from "react";
import { stream } from "@/lib/api";

export type Agent = {
  id: string;
  department_id: string;
  name: string;
  role_title: string;
  pipeline_role: string | null;
  status: string;
  current_action: string;
};
export type Handoff = { id: string; from: string; to: string };

const SHOW_MS = 2500;

// Trạng thái văn phòng do máy chủ đẩy về; mỗi lần chuyển giao chỉ diễn một lần
export function useOffice(base: string) {
  const [agents, setAgents] = useState<Agent[]>();
  const [handoffs, setHandoffs] = useState<Handoff[]>([]);
  const [error, setError] = useState("");
  const seen = useRef(new Set<string>());

  useEffect(() => {
    const abort = new AbortController();
    const timers: ReturnType<typeof setTimeout>[] = [];

    function receive(text: string) {
      const data: { agents: Agent[]; handoffs: Handoff[] } = JSON.parse(text);
      setAgents(data.agents);
      setError("");
      const fresh = data.handoffs.filter((h) => !seen.current.has(h.id));
      if (!fresh.length) return;
      fresh.forEach((h) => seen.current.add(h.id));
      setHandoffs((current) => [...current, ...fresh]);
      timers.push(setTimeout(() => setHandoffs((current) => current.filter((h) => !fresh.includes(h))), SHOW_MS));
    }

    (async () => {
      while (!abort.signal.aborted) {
        try {
          await stream(`${base}/office/stream`, receive, abort.signal);
        } catch (e) {
          if (abort.signal.aborted) return;
          setError(e instanceof Error ? e.message : "Mất kết nối");
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    })();

    return () => {
      abort.abort();
      timers.forEach(clearTimeout);
    };
  }, [base]);

  return { agents, handoffs, error };
}
