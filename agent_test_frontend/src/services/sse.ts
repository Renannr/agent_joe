import type { ChatStreamEvent } from "@/models/chat";

/**
 * Convert an SSE response body into typed events. Each message is a
 * `data: {...}` block ended by a blank line; malformed chunks are skipped.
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
				// malformed chunk — ignore
			}
		}
	}
}
