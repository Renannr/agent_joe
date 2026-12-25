import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { memo } from "react";
import { getMessageActions } from "@/lib/actions";
import {
	type ApprovalDecision,
	type MessageBlock,
} from "@/models/chat";
import ApprovalBlock from "./approvalBlock";
import ThinkingBlock from "./thinkingBlock";
import ToolCallBlock from "./toolCallBlock";
import UserInputBlock from "./userInputBlock";
import TypingDots from "./typingDots";

/**
 * Block dispatcher for agent messages; tool calls become one actions
 * timeline (see lib/actions.ts). Memo: old messages don't re-render.
 */
function MessageBlocks({
	blocks,
	isStreaming,
	msgId,
	isLatestAgent,
	onUserInputSubmit,
	onUserInputCancel,
	onApprovalResolve,
}: {
	blocks: MessageBlock[];
	isStreaming?: boolean;
	msgId: string;
	/** This message is the agent's last one in the conversation (the "main" one). */
	isLatestAgent?: boolean;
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
	const { groups, firstToolIdx, shimmer } = getMessageActions(blocks, isStreaming);

	return (
		// max-w-full: with items-start the root measures fit-content; a nowrap
		// label inside raises min-content past the row — max-width clamps it.
		<div className="flex flex-col gap-1.5 items-start min-w-0 max-w-full">
			{blocks.map((block, i) => {
				if (block.type === "thinking") {
					// A thought preceding tool calls lives inside the "actions" element.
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
							groups={groups}
							shimmer={shimmer}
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

				if (block.type === "approval") {
					return (
						<ApprovalBlock
							key={i}
							requests={block.requests}
							decisions={block.decisions}
							onResolve={(toolCallId, decision) =>
								onApprovalResolve(msgId, i, toolCallId, decision)
							}
						/>
					);
				}

				if (block.type === "error") {
					return (
						<div
							key={i}
							className="text-sm leading-relaxed wrap-anywhere min-w-0 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive"
						>
							{block.content}
						</div>
					);
				}

				if (block.type === "response") {
					return (
						<div
							key={i}
							className="text-sm leading-relaxed wrap-anywhere min-w-0"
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

export default memo(MessageBlocks);
