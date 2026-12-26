export interface SessionSummary {
	session_id: string;
	name: string;
	preview: string;
	created_at: number;
	last_activity: number;
	run_count: number;
}

export interface SessionMetrics {
	session_id: string;
	tokens_in: number;
	tokens_out: number;
	total_tokens: number;
	thinking_tokens: number;
	tool_calls: number;
	runs: number;
}
