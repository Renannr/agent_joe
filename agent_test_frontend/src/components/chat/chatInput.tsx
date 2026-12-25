import { useEffect, useState } from "react";
import { ArrowUp, Check, ChevronDown, Globe, Square, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { listAgents } from "@/services/agentsService";
import type { AgentInfo } from "@/models/agent";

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
	const [input, setInput] = useState("");
	const [agents, setAgents] = useState<AgentInfo[]>([]);
	const [agentId, setAgentId] = useState("");

	useEffect(() => {
		let alive = true;
		listAgents().then((list) => {
			if (!alive) return;
			setAgents(list);
			setAgentId((prev) => prev || list[0]?.id || "");
		});
		return () => {
			alive = false;
		};
	}, []);

	const currentAgent = agents.find((agent) => agent.id === agentId);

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

	return (
		<div className="px-4 pb-4 pt-2">
			<div className="max-w-2xl mx-auto flex flex-col gap-1 rounded-2xl border border-border bg-background shadow-lg px-3 py-2 focus-within:border-ring">
				<Textarea
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onKeyDown={handleKeyDown}
					placeholder={t("chat.inputPlaceholder")}
					rows={1}
					className={cn(
						"resize-none font-mono text-sm border-0 bg-transparent shadow-none",
						"focus-visible:ring-0 min-h-10.5 max-h-40 overflow-y-auto px-1",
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
										onClick={() => setAgentId(agent.id)}
									>
										{agent.name}
										{agent.id === agentId && <Check size={14} className="ml-auto" />}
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
	);
}