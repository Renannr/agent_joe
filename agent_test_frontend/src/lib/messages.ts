import type { ChatMessage, ChatStreamEvent, MessageBlock } from "@/models/chat";

function replaceLast(blocks: MessageBlock[], block: MessageBlock): MessageBlock[] {
	const next = [...blocks];
	next[next.length - 1] = block;
	return next;
}

/**
 * Apply a stream event to the message block state: thinking/response/error
 * append to the last block of the same type; tool_call joins the last group.
 */
export function appendChatEvent(
	blocks: MessageBlock[],
	event: ChatStreamEvent,
): MessageBlock[] {
	const last = blocks[blocks.length - 1];

	if (event.type === "thinking") {
		if (last?.type === "thinking") {
			return replaceLast(blocks, {
				...last,
				content: last.content + (event.content ?? ""),
			});
		}
		return [...blocks, { type: "thinking", content: event.content ?? "" }];
	}

	if (event.type === "response") {
		if (last?.type === "response") {
			return replaceLast(blocks, {
				...last,
				content: last.content + (event.content ?? ""),
			});
		}
		return [...blocks, { type: "response", content: event.content ?? "" }];
	}

	if (event.type === "tool_call") {
		const call = { tool_name: event.tool_name, arguments: event.arguments };
		if (last?.type === "tool_call_group") {
			return replaceLast(blocks, { ...last, tools: [...last.tools, call] });
		}
		return [...blocks, { type: "tool_call_group", tools: [call] }];
	}

	if (event.type === "error") {
		const text = event.content ?? "";
		if (last?.type === "error") {
			return replaceLast(blocks, { ...last, content: last.content + text });
		}
		return [...blocks, { type: "error", content: text }];
	}

	if (event.type === "approval") {
		// Gated commands from the same pause merge into one block — the
		// continue is all-or-nothing, so decisions must travel together.
		const request = {
			tool_call_id: event.tool_call_id,
			tool_name: event.tool_name,
			arguments: event.arguments ?? {},
		};
		if (last?.type === "approval") {
			return replaceLast(blocks, {
				...last,
				requests: [...last.requests, request],
			});
		}
		return [...blocks, { type: "approval", requests: [request], decisions: {} }];
	}

	return [...blocks, { type: "user_input", fields: event.fields ?? [], answered: false }];
}

/** Text of the first response — the content of the user bubble. */
export function firstResponseText(blocks: MessageBlock[]): string {
	const first = blocks[0];
	return first?.type === "response" ? first.content : "";
}

/** Index of the last agent message (the conversation's "main" one), or -1. */
export function lastAgentIndex(messages: ChatMessage[]): number {
	return messages.reduce((acc, m, i) => (m.role === "agent" ? i : acc), -1);
}
