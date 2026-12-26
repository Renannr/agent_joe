import { apiUrl } from "./http";
import type { ApprovalDecision } from "@/models/chat";

interface ChatRequestOptions {
	message: string;
	sessionId: string;
	signal: AbortSignal;
	/** When true, the backend confirms gated tool calls server-side (no approval pause). */
	autoApprove?: boolean;
}

interface ContinueRequestOptions {
	sessionId: string;
	fieldValues?: Record<string, string>;
	/** Approval decisions — all-or-nothing: the backend requires one per pending command. */
	decisions?: { tool_call_id: string; decision: ApprovalDecision }[];
	signal: AbortSignal;
}

/** POST /api/chat — returns the raw response; the stream is consumed in sse.ts. */
export async function postChatMessage({
	message,
	sessionId,
	signal,
	autoApprove,
}: ChatRequestOptions): Promise<Response> {
	const res = await fetch(apiUrl("/api/chat"), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			message,
			session_id: sessionId,
			auto_approve: autoApprove ?? false,
		}),
		signal,
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res;
}

/** POST /api/chat/continue — resumes a paused run (answered fields and/or approval decisions). */
export async function postChatContinue({
	sessionId,
	fieldValues,
	decisions,
	signal,
}: ContinueRequestOptions): Promise<Response> {
	const res = await fetch(apiUrl("/api/chat/continue"), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			session_id: sessionId,
			field_values: fieldValues ?? {},
			decisions: decisions ?? [],
		}),
		signal,
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res;
}
