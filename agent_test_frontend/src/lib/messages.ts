import type { ChatMessage, ChatStreamEvent, MessageBlock } from "@/models/chat";

function replaceLast(blocks: MessageBlock[], block: MessageBlock): MessageBlock[] {
	const next = [...blocks];
	next[next.length - 1] = block;
	return next;
}

/**
 * Aplica um evento do stream ao estado de blocos da mensagem:
 * thinking/response/error concatenam no último bloco do mesmo tipo;
 * tool_call entra no último grupo (ou cria um); user_input vira bloco novo.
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
		// Comandos gateados do mesmo pause fundem num bloco só — o continue
		// é tudo-ou-nada, então as decisões precisam viajar juntas.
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

/** Texto da primeira resposta — o conteúdo da bolha do usuário. */
export function firstResponseText(blocks: MessageBlock[]): string {
	const first = blocks[0];
	return first?.type === "response" ? first.content : "";
}

/** Índice da última mensagem do agente (a "principal" da conversa), ou -1. */
export function lastAgentIndex(messages: ChatMessage[]): number {
	return messages.reduce((acc, m, i) => (m.role === "agent" ? i : acc), -1);
}
