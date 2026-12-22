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

/** Decisão do usuário sobre um comando pausado para aprovação. */
export type ApprovalDecision = "approve" | "reject";

/** Um comando gateado aguardando aprovação (chaveado por tool_call_id). */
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
	/** Epoch seconds (paridade com o backend/agno) — exibida abaixo da mensagem. */
	createdAt?: number;
}

/** Evento do stream SSE de /api/chat e /api/chat/continue. */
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
