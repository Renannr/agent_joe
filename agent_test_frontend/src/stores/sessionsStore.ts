import { create } from "zustand";
import type { SessionSummary } from "@/models/session";
import {
	deleteSession as deleteSessionRequest,
	listSessions,
} from "@/services/sessionsService";

interface SessionsState {
	sessions: SessionSummary[];
	loading: boolean;
	/** Session-operation error (load/delete) — shown in the sidebar. */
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
			console.error("Error loading sessions:", err);
		} finally {
			set({ loading: false });
		}
	},

	// Optimistic removal: leaves the list only after the DELETE confirms.
	remove: async (sessionId) => {
		await deleteSessionRequest(sessionId);
		set((state) => ({
			sessions: state.sessions.filter((s) => s.session_id !== sessionId),
		}));
	},
}));
