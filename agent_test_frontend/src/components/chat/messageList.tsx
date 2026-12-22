import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { firstResponseText, lastAgentIndex } from "@/lib/messages";
import { useAutoScroll } from "@/hooks/useAutoScroll";
import type { ApprovalDecision, ChatMessage } from "@/models/chat";
import MessageBlocks from "./messageBlock";
import UserMessage from "./userMessage";

/**
 * Lista de mensagens: bolha do usuário à direita, blocos do agente à
 * esquerda. O acompanhamento de scroll é comportamento de view
 * (useAutoScroll sobre o container com overflow).
 */
export default function MessageList({
	messages,
	isLoading,
	onUserInputSubmit,
	onUserInputCancel,
	onApprovalResolve,
}: {
	messages: ChatMessage[];
	/** Há um stream em andamento — define o modo de scroll. */
	isLoading?: boolean;
	onUserInputSubmit: (
		msgId: string,
		blockIndex: number,
		fieldValues: Record<string, string>,
	) => void;
	onUserInputCancel: (msgId: string, blockIndex: number) => void;
	onApprovalResolve: (
		msgId: string,
		blockIndex: number,
		toolCallId: string,
		decision: ApprovalDecision,
	) => void;
}) {
	const containerRef = useAutoScroll(messages, isLoading);
	const lastAgentIdx = lastAgentIndex(messages);

	return (
		<div ref={containerRef} className="flex-1 overflow-y-auto px-4 py-6">
			<div className="max-w-3xl mx-auto flex flex-col gap-4">
				{messages.length === 0 && (
					<p className="text-center text-muted-foreground text-sm mt-24 select-none">
						nenhuma mensagem ainda
					</p>
				)}

				{messages.map((msg, i) => (
					<div
						key={msg.id}
						className={cn(
							"flex flex-col max-w-4/5 min-w-0",
							msg.role === "user"
								? "self-end items-end"
								: "self-start items-start",
						)}
					>
						{msg.role === "user" ? (
							<UserMessage content={firstResponseText(msg.blocks)} />
						) : (
							<MessageBlocks
								blocks={msg.blocks}
								isStreaming={msg.isStreaming}
								msgId={msg.id}
								isLatestAgent={i === lastAgentIdx}
								onUserInputSubmit={onUserInputSubmit}
								onUserInputCancel={onUserInputCancel}
								onApprovalResolve={onApprovalResolve}
							/>
						)}
						{msg.createdAt != null && (
							<span className="mt-1 text-[11px] text-muted-foreground select-none">
								{formatDateTime(msg.createdAt)}
							</span>
						)}
					</div>
				))}
			</div>
		</div>
	);
}
