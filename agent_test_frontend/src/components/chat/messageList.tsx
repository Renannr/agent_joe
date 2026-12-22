import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { firstResponseText, lastAgentIndex } from "@/lib/messages";
import { useAutoScroll } from "@/hooks/useAutoScroll";
import type { ChatMessage } from "@/models/chat";
import MessageBlocks from "./messageBlock";
import UserMessage from "./userMessage";

/**
 * Lista de mensagens: bolha do usuário à direita, blocos do agente à
 * esquerda. O sentinel de scroll é comportamento de view (useAutoScroll).
 */
export default function MessageList({
	messages,
	onUserInputSubmit,
	onUserInputCancel,
}: {
	messages: ChatMessage[];
	onUserInputSubmit: (
		msgId: string,
		blockIndex: number,
		fieldValues: Record<string, string>,
	) => void;
	onUserInputCancel: (msgId: string, blockIndex: number) => void;
}) {
	const bottomRef = useAutoScroll(messages);
	const lastAgentIdx = lastAgentIndex(messages);

	return (
		<div className="flex-1 overflow-y-auto px-4 py-6">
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
							"flex flex-col max-w-[80%] min-w-0",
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
							/>
						)}
						{msg.createdAt != null && (
							<span className="mt-1 text-[11px] text-muted-foreground select-none">
								{formatDateTime(msg.createdAt)}
							</span>
						)}
					</div>
				))}

				<div ref={bottomRef} />
			</div>
		</div>
	);
}
