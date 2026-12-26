import { create } from "zustand";
import { v4 as uuidv4 } from "uuid";
import i18n from "@/i18n";
import type {
	ApprovalDecision,
	ChatMessage,
	ChatStreamEvent,
} from "@/models/chat";
import { appendChatEvent } from "@/lib/messages";
import { postChatContinue, postChatMessage } from "@/services/chatService";
import { parseSseEvents } from "@/services/sse";

// Outside the store: not rendered state, just controls the current stream.
let abortController: AbortController | null = null;

/** Max gap between two renders during streaming (ms). */
const STREAM_FLUSH_MS = 80;

/** Auto-approve toggle survives reloads (same pattern as the language key). */
const AUTO_APPROVE_KEY = "chat-auto-approve";

interface ChatState {
	messages: ChatMessage[];
	isLoading: boolean;
	sessionId: string;
	autoApprove: boolean;
	setAutoApprove: (on: boolean) => void;
	sendMessage: (text: string) => Promise<void>;
	continueWithInput: (
		msgId: string,
		blockIndex: number,
		fieldValues: Record<string, string>,
	) => Promise<void>;
	/**
	 * Records a decision for a paused command; continue fires only when all
	 * decisions in the block are taken (agno rejects partial sends).
	 */
	resolveApproval: (
		msgId: string,
		blockIndex: number,
		toolCallId: string,
		decision: ApprovalDecision,
	) => Promise<void>;
	stop: () => void;
	newSession: () => void;
	loadSession: (id: string, history: ChatMessage[]) => void;
}

export const useChatStore = create<ChatState>()((set, get) => {
	/**
	 * Consume the SSE stream into agent message blocks. Events coalesce in
	 * STREAM_FLUSH_MS windows — per-token renders would saturate the thread.
	 */
	const runStream = async (response: Response, agentMsgId: string) => {
		if (!response.body) throw new Error("No response body");
		let pending: ChatStreamEvent[] = [];
		let flushTimer: ReturnType<typeof setTimeout> | null = null;

		const flush = () => {
			flushTimer = null;
			if (pending.length === 0) return;
			const events = pending;
			pending = [];
			set((state) => ({
				messages: state.messages.map((msg) =>
					msg.id === agentMsgId
						? { ...msg, blocks: events.reduce(appendChatEvent, msg.blocks) }
						: msg,
				),
			}));
		};

		try {
			for await (const event of parseSseEvents(response.body)) {
				pending.push(event);
				flushTimer ??= setTimeout(flush, STREAM_FLUSH_MS);
			}
		} finally {
			// Close the pending window (stream end or abort) — nothing is lost.
			if (flushTimer !== null) clearTimeout(flushTimer);
			flush();
		}
	};

	/** Create the empty agent message, turn on loading and the AbortController. */
	const startAgentMessage = (agentMsgId: string): AbortController => {
		const agentMsg: ChatMessage = {
			id: agentMsgId,
			role: "agent",
			blocks: [],
			isStreaming: true,
		};
		set((state) => ({ messages: [...state.messages, agentMsg], isLoading: true }));
		abortController = new AbortController();
		return abortController;
	};

	const failMessage = (agentMsgId: string, errorMessage: string) => {
		set((state) => ({
			messages: state.messages.map((msg) =>
				msg.id === agentMsgId
					? {
							...msg,
							blocks: [{ type: "error", content: errorMessage }],
							isStreaming: false,
						}
					: msg,
			),
		}));
	};

	const finishMessage = (agentMsgId: string) => {
		// Response time is recorded when the stream ends — mirrors the history
		// created_at (last assistant message of the turn).
		const finishedAt = Math.floor(Date.now() / 1000);
		set((state) => ({
			messages: state.messages.map((msg) =>
				msg.id === agentMsgId
					? { ...msg, isStreaming: false, createdAt: finishedAt }
					: msg,
			),
			isLoading: false,
		}));
	};

	return {
		messages: [],
		isLoading: false,
		sessionId: uuidv4(),
		autoApprove: localStorage.getItem(AUTO_APPROVE_KEY) === "true",

		setAutoApprove: (on) => {
			localStorage.setItem(AUTO_APPROVE_KEY, String(on));
			set({ autoApprove: on });
		},

		sendMessage: async (text) => {
			const trimmed = text.trim();
			if (!trimmed || get().isLoading) return;

			const userMsg: ChatMessage = {
				id: uuidv4(),
				role: "user",
				blocks: [{ type: "response", content: trimmed }],
				createdAt: Math.floor(Date.now() / 1000),
			};
			const agentMsgId = uuidv4();
			set((state) => ({ messages: [...state.messages, userMsg] }));
			const { signal } = startAgentMessage(agentMsgId);

			try {
				const response = await postChatMessage({
					message: trimmed,
					sessionId: get().sessionId,
					signal,
					autoApprove: get().autoApprove,
				});
				await runStream(response, agentMsgId);
			} catch (err: unknown) {
				if (err instanceof Error && err.name === "AbortError") return;
				failMessage(agentMsgId, i18n.t("errors.connect"));
			} finally {
				finishMessage(agentMsgId);
			}
		},

		continueWithInput: async (msgId, blockIndex, fieldValues) => {
			// Mark the input block as answered.
			set((state) => ({
				messages: state.messages.map((msg) => {
					if (msg.id !== msgId) return msg;
					const blocks = [...msg.blocks];
					const block = blocks[blockIndex];
					if (block?.type === "user_input") {
						blocks[blockIndex] = { ...block, answered: true };
					}
					return { ...msg, blocks };
				}),
			}));

			const agentMsgId = uuidv4();
			const { signal } = startAgentMessage(agentMsgId);

			try {
				const response = await postChatContinue({
					sessionId: get().sessionId,
					fieldValues,
					signal,
				});
				await runStream(response, agentMsgId);
			} catch (err: unknown) {
				if (err instanceof Error && err.name === "AbortError") return;
				failMessage(agentMsgId, i18n.t("errors.continue"));
			} finally {
				finishMessage(agentMsgId);
			}
		},

		resolveApproval: async (msgId, blockIndex, toolCallId, decision) => {
			// Double-click guard: only continue with a stopped stream.
			if (get().isLoading) return;

			const msg = get().messages.find((m) => m.id === msgId);
			const block = msg?.blocks[blockIndex];
			if (block?.type !== "approval" || block.decisions[toolCallId]) return;

			const decisions: Record<string, ApprovalDecision> = {
				...block.decisions,
				[toolCallId]: decision,
			};
			const complete = block.requests.every(
				(r) => decisions[r.tool_call_id] !== undefined,
			);

			set((state) => ({
				messages: state.messages.map((m) =>
					m.id === msgId
						? {
								...m,
								blocks: m.blocks.map((b, i) =>
									i === blockIndex && b.type === "approval"
										? { ...b, decisions }
										: b,
								),
							}
						: m,
				),
			}));

			// All-or-nothing: the backend requires a decision per pending
			// command — continue fires only with the whole block resolved.
			if (!complete) return;

			const payload = block.requests.map((r) => ({
				tool_call_id: r.tool_call_id,
				decision: decisions[r.tool_call_id],
			}));
			const agentMsgId = uuidv4();
			const { signal } = startAgentMessage(agentMsgId);

			try {
				const response = await postChatContinue({
					sessionId: get().sessionId,
					decisions: payload,
					signal,
				});
				await runStream(response, agentMsgId);
			} catch (err: unknown) {
				if (err instanceof Error && err.name === "AbortError") return;
				failMessage(agentMsgId, i18n.t("errors.continue"));
			} finally {
				finishMessage(agentMsgId);
			}
		},

		stop: () => {
			abortController?.abort();
		},

		// Start a new conversation: fresh session id, empty chat.
		newSession: () => {
			abortController?.abort();
			set({ sessionId: uuidv4(), messages: [] });
		},

		// Replace the current conversation with a loaded history (session switch).
		loadSession: (id, history) => {
			abortController?.abort();
			set({ sessionId: id, messages: history });
		},
	};
});
