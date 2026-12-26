import { v4 as uuidv4 } from "uuid";
import type {
	ApprovalRequest,
	ChatMessage,
	MessageBlock,
	ToolCall,
	UserInputField,
} from "@/models/chat";
import type { SessionMetrics, SessionSummary } from "@/models/session";
import { apiUrl } from "./http";

// ---------- raw API formats (do not leak outside this service) ----------

interface ApiToolCall {
	tool_name: string;
	arguments?: Record<string, unknown> | null;
}

interface ApiApprovalRequest {
	tool_call_id: string;
	tool_name: string;
	arguments?: Record<string, unknown> | null;
}

interface ApiUserInputField {
	field_name: string;
	field_description: string;
	field_type: string;
}

interface ApiBlock {
	type: string;
	content?: string | null;
	tools?: ApiToolCall[] | null;
	requests?: ApiApprovalRequest[] | null;
	fields?: ApiUserInputField[] | null;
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
	if (block.type === "approval") {
		// Pause re-exposed by the backend (in-memory slot): gated commands
		// still undecided — history only carries the pending pause.
		const requests: ApprovalRequest[] = (block.requests ?? []).map((r) => ({
			tool_call_id: r.tool_call_id,
			tool_name: r.tool_name,
			arguments: r.arguments ?? {},
		}));
		if (requests.length === 0) return null;
		return { type: "approval", requests, decisions: {} };
	}
	if (block.type === "user_input") {
		const fields: UserInputField[] = block.fields ?? [];
		if (fields.length === 0) return null;
		return { type: "user_input", fields, answered: false };
	}
	return null;
}

// ---------- endpoints ----------

export async function listSessions(
	limit: number,
	offset = 0,
): Promise<{ sessions: SessionSummary[]; total: number }> {
	const params = new URLSearchParams({
		limit: String(limit),
		offset: String(offset),
	});
	const res = await fetch(`${apiUrl("/api/sessions")}?${params}`);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const data = await res.json();
	return { sessions: data.sessions ?? [], total: data.total ?? 0 };
}

/** Fetch a session's history and convert it to the ChatMessage model. */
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

/** GET /api/sessions/{id}/metrics — aggregated token/tool stats. */
export async function getSessionMetrics(
	sessionId: string,
): Promise<SessionMetrics> {
	const res = await fetch(apiUrl(`/api/sessions/${sessionId}/metrics`));
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return (await res.json()) as SessionMetrics;
}

/** DELETE /api/sessions/{id} — 404 counts as success (already gone). */
export async function deleteSession(sessionId: string): Promise<void> {
	const res = await fetch(apiUrl(`/api/sessions/${sessionId}`), {
		method: "DELETE",
	});
	if (res.status === 404) return;
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
}
