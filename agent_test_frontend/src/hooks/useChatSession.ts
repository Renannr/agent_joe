import { useCallback, useEffect, useRef } from "react";
import { useChatStore } from "@/stores/chatStore";
import { useSessionsStore } from "@/stores/sessionsStore";
import { getSessionMessages } from "@/services/sessionsService";
import { parseSessionId, pushChatRoute, pushHomeRoute } from "@/services/navigation";
import type { SessionSummary } from "@/models/session";
import type { ApprovalDecision } from "@/models/chat";

/**
 * Orquestração do workspace de chat: troca de sessão, novo chat, exclusão
 * e o espelhamento da sessão ativa na URL (History API manual).
 * Não renderiza nada — liga stores + navegação + efeitos de ciclo de vida.
 */
export function useChatSession() {
	const isLoading = useChatStore((s) => s.isLoading);
	const refresh = useSessionsStore((s) => s.refresh);
	const remove = useSessionsStore((s) => s.remove);
	// Erro de operações de sessão mora no store (estado de domínio) — não em
	// useState local, que o lint proíbe de tocar em paths síncronos de effect.
	const historyError = useSessionsStore((s) => s.historyError);
	const setHistoryError = useSessionsStore((s) => s.setHistoryError);

	// Ao terminar um stream a lista pode ter ganhado uma sessão nova
	// (primeira mensagem de um chat novo) — atualiza a sidebar.
	const wasLoading = useRef(false);
	useEffect(() => {
		if (wasLoading.current && !isLoading) refresh();
		wasLoading.current = isLoading;
	}, [isLoading, refresh]);

	// Carrega a lista de sessões no mount.
	useEffect(() => {
		refresh();
	}, [refresh]);

	// Troca o chat para a sessão e espelha o id na URL.
	// skipUrl=true quando a navegação já veio da URL (popstate/mount) —
	// aí pushState só poluiria o histórico com entrada duplicada.
	const openSession = useCallback(async (id: string, skipUrl = false) => {
		const chat = useChatStore.getState();
		if (id === chat.sessionId) return;
		if (chat.isLoading) chat.stop();
		try {
			const history = await getSessionMessages(id);
			// Só limpa o erro anterior quando o carregamento funciona — o
			// caminho síncrono fica sem setState (amigável a effects).
			setHistoryError(null);
			chat.loadSession(id, history);
			if (!skipUrl) pushChatRoute(id);
		} catch {
			setHistoryError("Não foi possível carregar a sessão.");
		}
	}, [setHistoryError]);

	const newChat = useCallback(() => {
		setHistoryError(null);
		useChatStore.getState().newSession();
		pushHomeRoute();
	}, [setHistoryError]);

	const deleteSession = useCallback(
		async (session: SessionSummary) => {
			setHistoryError(null);
			try {
				await remove(session.session_id);
				// Se era a sessão aberta, limpa o chat e começa uma nova.
				if (session.session_id === useChatStore.getState().sessionId) {
					useChatStore.getState().newSession();
					pushHomeRoute();
				}
			} catch {
				setHistoryError("Não foi possível excluir a sessão.");
			}
		},
		[remove, setHistoryError],
	);

	const send = useCallback((text: string) => {
		const { sessionId, sendMessage } = useChatStore.getState();
		sendMessage(text);
		// Chat novo: espelha o id da sessão na URL no primeiro envio,
		// pra conversa poder ser compartilhada pelo link.
		if (!parseSessionId()) pushChatRoute(sessionId);
	}, []);

	const continueWithInput = useCallback(
		(msgId: string, blockIndex: number, fieldValues: Record<string, string>) =>
			useChatStore.getState().continueWithInput(msgId, blockIndex, fieldValues),
		[],
	);

	const cancelUserInput = useCallback((msgId: string, blockIndex: number) => {
		// Envia fields vazios — agno trata como cancelamento
		useChatStore.getState().continueWithInput(msgId, blockIndex, {});
	}, []);

	const resolveApproval = useCallback(
		(
			msgId: string,
			blockIndex: number,
			toolCallId: string,
			decision: ApprovalDecision,
		) =>
			useChatStore
				.getState()
				.resolveApproval(msgId, blockIndex, toolCallId, decision),
		[],
	);

	const stop = useCallback(() => {
		useChatStore.getState().stop();
	}, []);

	// Num load fresco, restaura a sessão da URL (/chat/<id>).
	// Guard de ref: StrictMode roda o efeito duas vezes em dev.
	const mountDone = useRef(false);
	useEffect(() => {
		if (mountDone.current) return;
		mountDone.current = true;
		const id = parseSessionId();
		if (id) openSession(id, true);
	}, [openSession]);

	// Voltar/avançar do navegador seguem as mesmas regras da sidebar.
	useEffect(() => {
		const onPop = () => {
			const id = parseSessionId();
			if (id) {
				openSession(id, true);
			} else {
				setHistoryError(null);
				useChatStore.getState().newSession();
			}
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, [openSession, setHistoryError]);

	return {
		historyError,
		openSession,
		newChat,
		deleteSession,
		send,
		continueWithInput,
		cancelUserInput,
		resolveApproval,
		stop,
	};
}
