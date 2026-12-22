import { useCallback, useEffect, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import type { ChatMessage, MessageBlock, ToolCall } from "./useChat";

export interface SessionSummary {
  session_id: string;
  name: string;
  preview: string;
  created_at: number;
  last_activity: number;
  run_count: number;
}

// Raw shapes returned by GET /api/sessions/{id}
interface ApiToolCall {
  tool_name: string;
  arguments?: Record<string, unknown> | null;
}

interface ApiBlock {
  type: string;
  content?: string | null;
  tools?: ApiToolCall[] | null;
}

interface ApiMessage {
  role: "user" | "agent";
  blocks: ApiBlock[];
}

function toBlock(block: ApiBlock): MessageBlock | null {
  if (block.type === "thinking" || block.type === "response") {
    if (!block.content) return null;
    return { type: block.type, content: block.content };
  }
  if (block.type === "tool_call_group") {
    const tools: ToolCall[] = (block.tools ?? []).map((t) => ({
      tool_name: t.tool_name,
      arguments: t.arguments ?? undefined,
    }));
    if (tools.length === 0) return null;
    return { type: "tool_call_group", tools };
  }
  return null;
}

export function useSessions() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const baseUrl = import.meta.env.VITE_API_URL ?? "";

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${baseUrl}/api/sessions`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSessions(data.sessions ?? []);
    } catch (err) {
      console.error("Erro ao carregar sessões:", err);
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Fetches a session history and converts it to the frontend ChatMessage shape.
  const fetchHistory = useCallback(
    async (sessionId: string): Promise<ChatMessage[]> => {
      const res = await fetch(`${baseUrl}/api/sessions/${sessionId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const messages: ApiMessage[] = data.messages ?? [];
      return messages
        .map((m) => ({
          id: uuidv4(),
          role: m.role,
          blocks: (m.blocks ?? [])
            .map(toBlock)
            .filter((b): b is MessageBlock => b !== null),
        }))
        .filter((m) => m.blocks.length > 0);
    },
    [baseUrl],
  );

  // Deletes a session. 404 counts as success (it is already gone).
  const deleteSession = useCallback(
    async (sessionId: string): Promise<void> => {
      const res = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
        method: "DELETE",
      });
      if (res.status === 404) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    },
    [baseUrl],
  );

  return { sessions, loading, refresh, fetchHistory, deleteSession };
}