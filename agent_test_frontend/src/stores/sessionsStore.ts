import { create } from "zustand";
import type { SessionSummary } from "@/models/session";
import {
	deleteSession as deleteSessionRequest,
	listSessions,
} from "@/services/sessionsService";

/** Sessions per page in the sidebar load-more pagination. */
const PAGE_SIZE = 10;

/** Backend caps `limit` at 200 (sessions routes) — never request more. */
const MAX_LIMIT = 200;

interface SessionsState {
	sessions: SessionSummary[];
	/** Total sessions in the backend, same filter as the list. */
	total: number;
	loading: boolean;
	loadingMore: boolean;
	/** True while the list holds fewer sessions than the backend total. */
	hasMore: boolean;
	/** Session-operation error (load/delete) — shown in the sidebar. */
	historyError: string | null;
	refresh: () => Promise<void>;
	loadMore: () => Promise<void>;
	remove: (sessionId: string) => Promise<void>;
	setHistoryError: (message: string | null) => void;
}

export const useSessionsStore = create<SessionsState>()((set, get) => ({
	sessions: [],
	total: 0,
	loading: false,
	loadingMore: false,
	hasMore: false,
	historyError: null,

	setHistoryError: (message) => set({ historyError: message }),

	// Keeps however many sessions were already loaded (min one page), so a
	// refresh after sending a message does not collapse the list.
	refresh: async () => {
		set({ loading: true });
		try {
			const limit = Math.min(
				Math.max(get().sessions.length, PAGE_SIZE),
				MAX_LIMIT,
			);
			const { sessions, total } = await listSessions(limit);
			set({
				sessions,
				total,
				hasMore: sessions.length < total && sessions.length < MAX_LIMIT,
			});
		} catch (err) {
			console.error("Error loading sessions:", err);
		} finally {
			set({ loading: false });
		}
	},

	loadMore: async () => {
		const { sessions: current, loadingMore } = get();
		if (loadingMore || current.length >= MAX_LIMIT) return;
		set({ loadingMore: true });
		try {
			const { sessions: next, total } = await listSessions(
				PAGE_SIZE,
				current.length,
			);
			// Dedupe by id: a deletion between pages can shift the offset window.
			const seen = new Set(current.map((s) => s.session_id));
			const merged = [
				...current,
				...next.filter((s) => !seen.has(s.session_id)),
			];
			set({
				sessions: merged,
				total,
				hasMore: merged.length < total && merged.length < MAX_LIMIT,
			});
		} catch (err) {
			console.error("Error loading more sessions:", err);
		} finally {
			set({ loadingMore: false });
		}
	},

	// Optimistic removal: leaves the list only after the DELETE confirms.
	remove: async (sessionId) => {
		await deleteSessionRequest(sessionId);
		set((state) => ({
			sessions: state.sessions.filter((s) => s.session_id !== sessionId),
			total: Math.max(state.total - 1, 0),
		}));
	},
}));