import type { ChatStreamEvent } from "@/models/chat";

/**
 * Converte o corpo de uma resposta SSE em eventos tipados.
 * Cada mensagem é um bloco `data: {...}` terminado por linha em branco.
 * Chunk malformado é ignorado (mesma tolerância do parser original).
 */
export async function* parseSseEvents(
	body: ReadableStream<Uint8Array>,
): AsyncGenerator<ChatStreamEvent> {
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;

		buffer += decoder.decode(value, { stream: true });
		const chunks = buffer.split("\n\n");
		buffer = chunks.pop() ?? "";

		for (const chunk of chunks) {
			if (!chunk.startsWith("data: ")) continue;
			try {
				yield JSON.parse(chunk.slice(6)) as ChatStreamEvent;
			} catch {
				// chunk malformado, ignora
			}
		}
	}
}
