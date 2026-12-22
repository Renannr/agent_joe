import { create } from "zustand";
import { v4 as uuidv4 } from "uuid";
import type {
	ApprovalDecision,
	ChatMessage,
	ChatStreamEvent,
} from "@/models/chat";
import { appendChatEvent } from "@/lib/messages";
import { postChatContinue, postChatMessage } from "@/services/chatService";
import { parseSseEvents } from "@/services/sse";

// Fora do store: não é estado renderizado, só controla o stream atual.
let abortController: AbortController | null = null;

/** Intervalo máximo entre dois renders durante o streaming (ms). */
const STREAM_FLUSH_MS = 80;

interface ChatState {
	messages: ChatMessage[];
	isLoading: boolean;
	sessionId: string;
	sendMessage: (text: string) => Promise<void>;
	continueWithInput: (
		msgId: string,
		blockIndex: number,
		fieldValues: Record<string, string>,
	) => Promise<void>;
	/**
	 * Registra a decisão (aprovar/rejeitar) sobre um comando pausado. O
	 * continue só dispara quando todas as decisões do bloco estiverem
	 * tomadas — agno rejeita em silêncio qualquer chamada que continue sem
	 * decisão, então envio parcial é proibido.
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
	 * Consome o stream SSE e atualiza os blocos da mensagem do agente.
	 * Os eventos são coalescidos em janelas de STREAM_FLUSH_MS: um render
	 * por janela em vez de um por token. Sem isso, ~60 renders/s saturam a
	 * main thread (markdown reparseia a cada render) e o React junta os
	 * updates acumulados em pintas espaçadas — o texto aparece em blocos.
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
			// Fecha a janela pendente (fim do stream ou abort) — nada se perde.
			if (flushTimer !== null) clearTimeout(flushTimer);
			flush();
		}
	};

	/** Cria a mensagem vazia do agente, liga o loading e o AbortController. */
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
		// A hora da resposta é gravada quando o stream termina — espelha o
		// created_at do histórico (última mensagem assistant do turno).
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
				});
				await runStream(response, agentMsgId);
			} catch (err: unknown) {
				if (err instanceof Error && err.name === "AbortError") return;
				failMessage(agentMsgId, "Erro ao conectar com o servidor.");
			} finally {
				finishMessage(agentMsgId);
			}
		},

		continueWithInput: async (msgId, blockIndex, fieldValues) => {
			// Marca o bloco de input como respondido.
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
				failMessage(agentMsgId, "Erro ao continuar.");
			} finally {
				finishMessage(agentMsgId);
			}
		},

		resolveApproval: async (msgId, blockIndex, toolCallId, decision) => {
			// Guard de clique duplo: só continua com um stream parado.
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

			// Tudo-ou-nada: o backend exige decisão por comando pendente —
			// só dispara o continue com o bloco inteiro resolvido.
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
				failMessage(agentMsgId, "Erro ao continuar.");
			} finally {
				finishMessage(agentMsgId);
			}
		},

		stop: () => {
			abortController?.abort();
		},

		// Começa uma conversa nova: id de sessão novo, chat vazio.
		newSession: () => {
			abortController?.abort();
			set({ sessionId: uuidv4(), messages: [] });
		},

		// Substitui a conversa atual por um histórico carregado (troca de sessão).
		loadSession: (id, history) => {
			abortController?.abort();
			set({ sessionId: id, messages: history });
		},
	};
});
