import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ThinkingBlock from "./thinkingBlock";
import ToolCallBlock from "./toolCallBlock";
import UserInputBlock from "./userInputBlock";
import TypingDots from "./typingDots";
import { type MessageBlock } from "@/hooks/useChat";

export default function MessageBlocks({
	blocks,
	isStreaming,
	msgId,
	onUserInputSubmit,
	onUserInputCancel,
}: {
	blocks: MessageBlock[];
	isStreaming?: boolean;
	msgId: string;
	onUserInputSubmit: (
		msgId: string,
		blockIndex: number,
		fieldValues: Record<string, string>,
	) => void;
	onUserInputCancel: (msgId: string, blockIndex: number) => void;
}) {
	return (
		<div className="flex flex-col gap-1.5 items-start min-w-0">
			{blocks.map((block, i) => {
				if (block.type === "thinking") {
					return (
						<ThinkingBlock
							key={i}
							content={block.content}
							isStreaming={isStreaming}
						/>
					);
				}

				if (block.type === "tool_call_group") {
					return (
						<ToolCallBlock
							key={i}
							toolCalls={block.tools}
							shimmer={isStreaming && i === blocks.length - 1}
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
							className="rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere] min-w-0 bg-secondary text-foreground border border-border"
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
					<div className="rounded-2xl rounded-bl-sm px-4 py-2.5 bg-secondary border border-border">
						<TypingDots />
					</div>
				)}
		</div>
	);
}
