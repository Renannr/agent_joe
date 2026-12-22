import { create } from "zustand";
import type { SessionSummary } from "@/models/session";
import {
	deleteSession as deleteSessionRequest,
	listSessions,
} from "@/services/sessionsService";

interface SessionsState {
	sessions: SessionSummary[];
	loading: boolean;
	/** Erro de operações de sessão (carregar/excluir) — exibido na sidebar. */
	historyError: string | null;
	refresh: () => Promise<void>;
	remove: (sessionId: string) => Promise<void>;
	setHistoryError: (message: string | null) => void;
}

export const useSessionsStore = create<SessionsState>()((set) => ({
	sessions: [],
	loading: false,
	historyError: null,

	setHistoryError: (message) => set({ historyError: message }),

	refresh: async () => {
		set({ loading: true });
		try {
			const sessions = await listSessions();
			set({ sessions });
		} catch (err) {
			console.error("Erro ao carregar sessões:", err);
		} finally {
			set({ loading: false });
		}
	},

	// Remove otimista: some da lista só depois do DELETE confirmar.
	remove: async (sessionId) => {
		await deleteSessionRequest(sessionId);
		set((state) => ({
			sessions: state.sessions.filter((s) => s.session_id !== sessionId),
		}));
	},
}));
