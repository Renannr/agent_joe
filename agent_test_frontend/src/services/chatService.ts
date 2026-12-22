import { apiUrl } from "./http";

interface ChatRequestOptions {
	message: string;
	sessionId: string;
	signal: AbortSignal;
}

interface ContinueRequestOptions {
	sessionId: string;
	fieldValues: Record<string, string>;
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

/** POST /api/chat/continue — retoma um run pausado com os campos respondidos. */
export async function postChatContinue({
	sessionId,
	fieldValues,
	signal,
}: ContinueRequestOptions): Promise<Response> {
	const res = await fetch(apiUrl("/api/chat/continue"), {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ session_id: sessionId, field_values: fieldValues }),
		signal,
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res;
}
