import { useCallback, useEffect, useRef } from "react";
import i18n from "@/i18n";
import { useChatStore } from "@/stores/chatStore";
import { useSessionsStore } from "@/stores/sessionsStore";
import { getSessionMessages } from "@/services/sessionsService";
import { parseSessionId, pushChatRoute, pushHomeRoute } from "@/services/navigation";
import type { SessionSummary } from "@/models/session";
import type { ApprovalDecision } from "@/models/chat";

/**
 * Chat workspace orchestration: session switch, new chat, deletion and
 * mirroring the active session in the URL (manual History API).
 */
export function useChatSession() {
	const isLoading = useChatStore((s) => s.isLoading);
	const refresh = useSessionsStore((s) => s.refresh);
	const remove = useSessionsStore((s) => s.remove);
	// Session-operation errors live in the store (domain state) — not in local
	// useState, which lint forbids touching on synchronous effect paths.
	const historyError = useSessionsStore((s) => s.historyError);
	const setHistoryError = useSessionsStore((s) => s.setHistoryError);

	// When a stream ends the list may have gained a new session (first
	// message of a new chat) — refresh the sidebar.
	const wasLoading = useRef(false);
	useEffect(() => {
		if (wasLoading.current && !isLoading) refresh();
		wasLoading.current = isLoading;
	}, [isLoading, refresh]);

	// Load the session list on mount.
	useEffect(() => {
		refresh();
	}, [refresh]);

	// Switch the chat to the session and mirror the id in the URL. skipUrl=true
	// when navigation came from the URL (popstate/mount) — no duplicate entry.
	const openSession = useCallback(async (id: string, skipUrl = false) => {
		const chat = useChatStore.getState();
		if (id === chat.sessionId) return;
		if (chat.isLoading) chat.stop();
		try {
			const history = await getSessionMessages(id);
			// Only clear the previous error when loading works — the
			// synchronous path stays free of setState (effect-friendly).
			setHistoryError(null);
			chat.loadSession(id, history);
			if (!skipUrl) pushChatRoute(id);
		} catch {
			setHistoryError(i18n.t("errors.loadSession"));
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
				// If it was the open session, clear the chat and start a new one.
				if (session.session_id === useChatStore.getState().sessionId) {
					useChatStore.getState().newSession();
					pushHomeRoute();
				}
			} catch {
				setHistoryError(i18n.t("errors.deleteSession"));
			}
		},
		[remove, setHistoryError],
	);

	const send = useCallback((text: string) => {
		const { sessionId, sendMessage } = useChatStore.getState();
		sendMessage(text);
		// New chat: mirror the session id in the URL on first send, so the
		// conversation can be shared by link.
		if (!parseSessionId()) pushChatRoute(sessionId);
	}, []);

	const continueWithInput = useCallback(
		(msgId: string, blockIndex: number, fieldValues: Record<string, string>) =>
			useChatStore.getState().continueWithInput(msgId, blockIndex, fieldValues),
		[],
	);

	const cancelUserInput = useCallback((msgId: string, blockIndex: number) => {
		// Send empty fields — agno treats that as cancellation.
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

	// On a fresh load, restore the session from the URL (/chat/<id>).
	// Ref guard: StrictMode runs the effect twice in dev.
	const mountDone = useRef(false);
	useEffect(() => {
		if (mountDone.current) return;
		mountDone.current = true;
		const id = parseSessionId();
		if (id) openSession(id, true);
	}, [openSession]);

	// Browser back/forward follow the same rules as the sidebar.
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
