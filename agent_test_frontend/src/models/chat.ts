export type MessageRole = "user" | "agent";

export interface ToolCall {
	tool_name: string;
	arguments?: Record<string, unknown>;
}

export interface UserInputField {
	field_name: string;
	field_description: string;
	field_type: string;
}

/** User decision on a command paused for approval. */
export type ApprovalDecision = "approve" | "reject";

/** A gated command awaiting approval (keyed by tool_call_id). */
export interface ApprovalRequest {
	tool_call_id: string;
	tool_name: string;
	arguments: Record<string, unknown>;
}

export type MessageBlock =
	| { type: "thinking"; content: string }
	| { type: "response"; content: string }
	| { type: "tool_call_group"; tools: ToolCall[] }
	| { type: "user_input"; fields: UserInputField[]; answered: boolean }
	| {
			type: "approval";
			requests: ApprovalRequest[];
			decisions: Record<string, ApprovalDecision>;
	  }
	| { type: "error"; content: string };

export interface ChatMessage {
	id: string;
	role: MessageRole;
	blocks: MessageBlock[];
	isStreaming?: boolean;
	/** Epoch seconds (parity with backend/agno) — shown below the message. */
	createdAt?: number;
}

/** Event from the SSE stream of /api/chat and /api/chat/continue. */
export type ChatStreamEvent =
	| { type: "thinking"; content?: string }
	| { type: "response"; content?: string }
	| { type: "tool_call"; tool_name: string; arguments?: Record<string, unknown> }
	| { type: "user_input"; fields?: UserInputField[] }
	| {
			type: "approval";
			tool_call_id: string;
			tool_name: string;
			arguments?: Record<string, unknown>;
	  }
	| { type: "error"; content?: string };
