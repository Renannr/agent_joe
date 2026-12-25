import type { AgentInfo } from "@/models/agent";

/** Mock until the backend exposes GET /api/agents. */
export async function listAgents(): Promise<AgentInfo[]> {
	return [{ id: "joe", name: "Joe" }];
}