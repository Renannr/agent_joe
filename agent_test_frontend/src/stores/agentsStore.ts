import { create } from "zustand";
import type { AgentInfo } from "@/models/agent";
import { listAgents } from "@/services/agentsService";

interface AgentsState {
	agents: AgentInfo[];
	loading: boolean;
	selectedId: string;
	loadAgents: () => Promise<void>;
	setSelected: (id: string) => void;
}

export const useAgentsStore = create<AgentsState>()((set, get) => ({
	agents: [],
	loading: false,
	selectedId: "",

	// Fetch once per page load: repeated calls are no-ops while cached.
	loadAgents: async () => {
		if (get().loading || get().agents.length > 0) return;
		set({ loading: true });
		try {
			const agents = await listAgents();
			set((state) => ({
				agents,
				selectedId: state.selectedId || agents[0]?.id || "",
			}));
		} catch (err) {
			console.error("Error loading agents:", err);
		} finally {
			set({ loading: false });
		}
	},

	setSelected: (id) => set({ selectedId: id }),
}));