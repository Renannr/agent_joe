import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ThinkingBlock from "./thinkingBlock";
import ToolCallBlock, { buildActionGroups } from "./toolCallBlock";
import UserInputBlock from "./userInputBlock";
import TypingDots from "./typingDots";
import { type MessageBlock } from "@/hooks/useChat";

export default function MessageBlocks({
	blocks,
	isStreaming,
	msgId,
	isLatestAgent,
	onUserInputSubmit,
	onUserInputCancel,
}: {
	blocks: MessageBlock[];
	isStreaming?: boolean;
	msgId: string;
	/** Esta mensagem é a última do agente na conversa (a "principal"). */
	isLatestAgent?: boolean;
	onUserInputSubmit: (
		msgId: string,
		blockIndex: number,
		fieldValues: Record<string, string>,
	) => void;
	onUserInputCancel: (msgId: string, blockIndex: number) => void;
}) {
	// Todas as tool calls da mensagem viram uma linha do tempo de ações,
	// posicionada onde aparece o primeiro grupo. Pensamentos que
	// antecedem cada chamada viajam para dentro dela em vez de ficarem
	// espalhados pela conversa.
	const actionGroups = buildActionGroups(blocks);
	const firstToolIdx = blocks.findIndex((b) => b.type === "tool_call_group");
	const actionsShimmer =
		isStreaming && blocks[blocks.length - 1]?.type === "tool_call_group";

	return (
		<div className="flex flex-col gap-1.5 items-start min-w-0">
			{blocks.map((block, i) => {
				if (block.type === "thinking") {
					// Pensamento que antecede tool calls vive dentro do "ações".
					if (blocks[i + 1]?.type === "tool_call_group") return null;
					return (
						<ThinkingBlock
							key={i}
							content={block.content}
							isStreaming={isStreaming}
						/>
					);
				}

				if (block.type === "tool_call_group") {
					if (i !== firstToolIdx) return null;
					return (
						<ToolCallBlock
							key={i}
							groups={actionGroups}
							shimmer={actionsShimmer}
							defaultOpen={isStreaming || isLatestAgent}
						/>
					);
				}

				if (block.type === "user_input") {
					return (
						<UserInputBlock
							key={i}
							fields={block.fields}
							answered={block.answered}
							onSubmit={(fieldValues) =>
								onUserInputSubmit(msgId, i, fieldValues)
							}
							onCancel={() => onUserInputCancel(msgId, i)}
						/>
					);
				}

				if (block.type === "response") {
					return (
						<div
							key={i}
							className="text-sm leading-relaxed [overflow-wrap:anywhere] min-w-0"
						>
							{block.content ? (
								<div className="prose prose-sm max-w-none">
									<ReactMarkdown
										remarkPlugins={[remarkGfm]}
										skipHtml
										components={{
											table: ({ node, ...props }) => (
												<div className="overflow-x-auto">
													<table {...props} />
												</div>
											),
											a: ({ node, ...props }) => (
												<a {...props} target="_blank" rel="noreferrer" />
											),
										}}
									>
										{block.content}
									</ReactMarkdown>
								</div>
							) : isStreaming && i === blocks.length - 1 ? (
								<TypingDots />
							) : null}
						</div>
					);
				}

				return null;
			})}

			{isStreaming &&
				!blocks.some((b) => b.type === "response" && b.content) && (
					<TypingDots />
				)}
		</div>
	);
}
