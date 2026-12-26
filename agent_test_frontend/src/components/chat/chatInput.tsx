import { useEffect, useRef, useState } from "react";
import { ArrowUp, Check, ChevronDown, Globe, Square, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import SessionMetricsBadge from "./sessionMetricsBadge";
import { cn } from "@/lib/utils";
import { useAgentsStore } from "@/stores/agentsStore";
import { useChatStore } from "@/stores/chatStore";

const MAX_LINES = 5;

export default function ChatInput({
	isLoading,
	onSend,
	onStop,
}: {
	isLoading: boolean;
	onSend: (text: string) => void;
	onStop: () => void;
}) {
	const { t } = useTranslation();
	const { agents, selectedId, setSelected, loadAgents } = useAgentsStore();
	const { autoApprove, setAutoApprove } = useChatStore();
	const sessionId = useChatStore((s) => s.sessionId);
	const hasMessages = useChatStore((s) => s.messages.length > 0);
	const [input, setInput] = useState("");

	// Idempotent: the store fetches once per page load.
	useEffect(() => {
		loadAgents();
	}, [loadAgents]);

	const currentAgent = agents.find((agent) => agent.id === selectedId);

	const submit = () => {
		onSend(input);
		setInput("");
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			submit();
		}
	};

	const textareaRef = useRef<HTMLTextAreaElement>(null);

	// Grows with the content up to MAX_LINES, then overflow-y-auto scrolls.
	// JS instead of field-sizing: support varies across browsers.
	useEffect(() => {
		const el = textareaRef.current;
		if (!el) return;
		const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(el);
		const max =
			parseFloat(lineHeight) * MAX_LINES +
			parseFloat(paddingTop) +
			parseFloat(paddingBottom);
		el.style.height = "auto";
		el.style.height = `${Math.min(el.scrollHeight, max)}px`;
	}, [input]);

	return (
		<div className="px-4 pb-4 pt-2">
			<div className="relative max-w-3xl mx-auto">
				{hasMessages && <SessionMetricsBadge sessionId={sessionId} />}
				<div className="flex flex-col gap-1 rounded-2xl border border-border bg-background shadow-xl px-3 py-2 focus-within:border-ring">
				<Textarea
					ref={textareaRef}
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onKeyDown={handleKeyDown}
					placeholder={t("chat.inputPlaceholder")}
					rows={1}
					className={cn(
						"resize-none font-mono text-sm border-0 bg-transparent shadow-none",
						"focus-visible:ring-0 min-h-10.5 overflow-y-auto px-1",
					)}
				/>
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-2">
						<Button
							size="icon-sm"
							variant="ghost"
							aria-label={t("chat.uploadFile")}
							className="rounded-xl text-muted-foreground hover:text-foreground"
						>
							<Upload size={16} />
						</Button>
						<Button
							size="icon-sm"
							variant="ghost"
							aria-label={t("chat.webSearch")}
							className="rounded-xl text-muted-foreground hover:text-foreground"
						>
							<Globe size={16} />
						</Button>
						{/* Label não associa a um button (Radix): o clique vai no span. */}
						<div className="flex items-center gap-1.5 select-none">
							<Checkbox
								checked={autoApprove}
								onCheckedChange={(checked) => setAutoApprove(checked === true)}
								aria-label={t("chat.autoApproveTools")}
								className="size-3.5 rounded-[3px]"
							/>
							<span
								onClick={() => setAutoApprove(!autoApprove)}
								className="cursor-pointer text-xs text-muted-foreground hover:text-foreground"
							>
								{t("chat.autoApproveTools")}
							</span>
						</div>
					</div>
					<div className="flex items-center gap-1">
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="sm"
									aria-label={t("chat.selectAgent")}
									className="rounded-xl font-mono text-muted-foreground hover:text-foreground"
								>
									{currentAgent?.name ?? t("chat.selectAgent")}
									<ChevronDown size={14} />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent side="top" align="end" className="min-w-28 font-mono">
								{agents.map((agent) => (
									<DropdownMenuItem
										key={agent.id}
										onClick={() => setSelected(agent.id)}
									>
										{agent.name}
										{agent.id === selectedId && <Check size={14} className="ml-auto" />}
									</DropdownMenuItem>
								))}
							</DropdownMenuContent>
						</DropdownMenu>
						{isLoading ? (
							<Button
								onClick={onStop}
								size="icon"
								variant="outline"
								className="shrink-0 rounded-xl text-muted-foreground"
							>
								<Square size={16} />
							</Button>
						) : (
							<Button
								onClick={submit}
								disabled={!input.trim()}
								size="icon"
								variant="secondary"
								className="shrink-0 rounded-xl"
							>
								<ArrowUp size={16} />
							</Button>
						)}
					</div>
				</div>
				</div>
			</div>
		</div>
	);
}