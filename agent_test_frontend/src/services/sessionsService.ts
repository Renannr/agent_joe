import { v4 as uuidv4 } from "uuid";
import type { ChatMessage, MessageBlock, ToolCall } from "@/models/chat";
import type { SessionSummary } from "@/models/session";
import { apiUrl } from "./http";

// ---------- formatos crus da API (não vazam para fora deste service) ----------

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
	created_at?: number | null;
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

// ---------- endpoints ----------

export async function listSessions(): Promise<SessionSummary[]> {
	const res = await fetch(apiUrl("/api/sessions"));
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const data = await res.json();
	return data.sessions ?? [];
}

/** Busca o histórico de uma sessão e o converte para o modelo ChatMessage. */
export async function getSessionMessages(
	sessionId: string,
): Promise<ChatMessage[]> {
	const res = await fetch(apiUrl(`/api/sessions/${sessionId}`));
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const data = await res.json();
	const messages: ApiMessage[] = data.messages ?? [];
	return messages
		.map((m) => ({
			id: uuidv4(),
			role: m.role,
			createdAt: m.created_at ?? undefined,
			blocks: (m.blocks ?? [])
				.map(toBlock)
				.filter((b): b is MessageBlock => b !== null),
		}))
		.filter((m) => m.blocks.length > 0);
}

/** DELETE /api/sessions/{id} — 404 conta como sucesso (já foi embora). */
export async function deleteSession(sessionId: string): Promise<void> {
	const res = await fetch(apiUrl(`/api/sessions/${sessionId}`), {
		method: "DELETE",
	});
	if (res.status === 404) return;
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
}
