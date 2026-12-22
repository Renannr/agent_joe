import { apiUrl } from "./http";
import type { ApprovalDecision } from "@/models/chat";

interface ChatRequestOptions {
	message: string;
	sessionId: string;
	signal: AbortSignal;
}

interface ContinueRequestOptions {
	sessionId: string;
	fieldValues?: Record<string, string>;
	/** Decisões de aprovação — tudo-ou-nada: o backend exige decisão por comando pendente. */
	decisions?: { tool_call_id: string; decision: ApprovalDecision }[];
	signal: AbortSignal;
}

/** POST /api/chat — retorna a resposta crua; o stream é consumido em sse.ts. */
export async function postChatMessage({
	message,
	sessionId,
	signal,
}: ChatRequestOptions): Promise<Response> {
	const res = await fetch(apiUrl("/api/chat"), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ message, session_id: sessionId }),
		signal,
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res;
}

/** POST /api/chat/continue — retoma um run pausado (campos respondidos e/ou decisões de aprovação). */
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
