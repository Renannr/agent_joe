import type { AgentInfo } from "@/models/agent";
import { apiUrl } from "./http";

export async function listAgents(): Promise<AgentInfo[]> {
	const res = await fetch(apiUrl("/api/agents"));
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const data = await res.json();
	return data ?? [];
}