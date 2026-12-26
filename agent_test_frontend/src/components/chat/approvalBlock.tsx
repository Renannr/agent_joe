import { Check, ShieldAlert, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { describeTool } from "@/lib/actions";
import { cn } from "@/lib/utils";
import type { ApprovalDecision, ApprovalRequest } from "@/models/chat";

/**
 * Command approval box: gated tools pause the run until the user decides.
 * Shows the exact call arguments — the human is the filter.
 */
export default function ApprovalBlock({
	requests,
	decisions,
	onResolve,
}: {
	requests: ApprovalRequest[];
	decisions: Record<string, ApprovalDecision>;
	onResolve: (toolCallId: string, decision: ApprovalDecision) => void;
}) {
	const { t } = useTranslation();
	return (
		<div className="rounded-2xl rounded-bl-sm border border-border bg-secondary px-4 py-3 flex flex-col gap-3 w-full max-w-md shadow-md">
			<div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
				<ShieldAlert size={13} />
				{t("chat.approvalNeeded")}
			</div>

			{requests.map((req) => {
				const decision = decisions[req.tool_call_id];
				return (
					<div key={req.tool_call_id} className="flex flex-col gap-2">
						<div className="text-xs font-mono text-foreground leading-snug">
							{describeTool({
								tool_name: req.tool_name,
								arguments: req.arguments,
							})}
						</div>

						<pre className="max-h-40 overflow-y-auto rounded-lg bg-background border border-border px-3 py-2 text-xs font-mono text-foreground whitespace-pre-wrap break-words min-w-0">
							{formatArgs(req.arguments)}
						</pre>

						{decision ? (
							<div
								className={cn(
									"flex items-center gap-1.5 text-xs font-mono",
									decision === "approve"
										? "text-foreground"
										: "text-muted-foreground",
								)}
							>
								{decision === "approve" ? (
									<Check size={12} />
								) : (
									<X size={12} />
								)}
								{decision === "approve" ? t("chat.approved") : t("chat.rejected")}
							</div>
						) : (
							<div className="flex items-center justify-end gap-2">
								<button
									onClick={() => onResolve(req.tool_call_id, "reject")}
									className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
								>
									<X size={12} />
									{t("chat.reject")}
								</button>
								<button
									onClick={() => onResolve(req.tool_call_id, "approve")}
									className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg bg-foreground text-background hover:opacity-90 transition-opacity"
								>
									<Check size={12} />
									{t("chat.approve")}
								</button>
							</div>
						)}
					</div>
				);
			})}
		</div>
	);
}

/** Call arguments: strings (command, code) raw, the rest as JSON. */
function formatArgs(args: Record<string, unknown>): string {
	return Object.entries(args ?? {})
		.map(([key, value]) => {
			const rendered =
				typeof value === "string" ? value : JSON.stringify(value, null, 2);
			return `${key}: ${rendered ?? String(value)}`;
		})
		.join("\n\n");
}