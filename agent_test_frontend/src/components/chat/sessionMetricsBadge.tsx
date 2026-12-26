import { useState } from "react";
import { Info, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { SessionMetrics } from "@/models/session";
import { getSessionMetrics } from "@/services/sessionsService";
import { useChatStore } from "@/stores/chatStore";

interface FetchResult {
	sid: string;
	/** Message count when the fetch landed — invalidates the cache after a new run. */
	msgs: number;
	metrics: SessionMetrics | null;
	error: boolean;
}

/**
 * (i) badge floating over the input corner: hovering fetches the session
 * metrics and shows them in a popover above the icon.
 */
export default function SessionMetricsBadge({
	sessionId,
}: {
	sessionId: string;
}) {
	const { t } = useTranslation();
	const [result, setResult] = useState<FetchResult | null>(null);
	const [loading, setLoading] = useState(false);
	const [hovered, setHovered] = useState(false);
	const msgCount = useChatStore((s) => s.messages.length);

	// Result rides its session id: switching sessions ignores stale data
	// without any reset effect.
	const current = result?.sid === sessionId ? result : null;
	const metrics = current?.metrics ?? null;

	const handleEnter = () => {
		setHovered(true);
		// Cache hit: same session and no new run since the fetch — no request.
		if (result?.sid === sessionId && !result.error && result.msgs === msgCount) {
			return;
		}
		setLoading(true);
		getSessionMetrics(sessionId)
			.then((data) =>
				setResult({ sid: sessionId, msgs: msgCount, metrics: data, error: false }),
			)
			.catch(() =>
				setResult({ sid: sessionId, msgs: msgCount, metrics: null, error: true }),
			)
			.finally(() => setLoading(false));
	};

	const rows: [string, number][] = metrics
		? [
				[t("chat.tokensIn"), metrics.tokens_in],
				[t("chat.tokensOut"), metrics.tokens_out],
				[t("chat.totalTokens"), metrics.total_tokens],
				[t("chat.thinkingTokens"), metrics.thinking_tokens],
				[t("chat.toolCalls"), metrics.tool_calls],
				[t("chat.runs"), metrics.runs],
			]
		: [];

	return (
		<div
			className="absolute -top-2 -right-2"
			onMouseEnter={handleEnter}
			onMouseLeave={() => setHovered(false)}
		>
			<div className="flex size-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm">
				<Info size={13} />
			</div>
			{hovered && (
				<div className="absolute bottom-full right-0 mb-2 w-48 rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-md">
					{current?.error ? (
						<p className="text-xs text-muted-foreground">
							{t("chat.metricsError")}
						</p>
					) : loading && !metrics ? (
						<p className="flex items-center gap-2 text-xs text-muted-foreground">
							<Loader2 size={12} className="animate-spin" />
							{t("chat.metricsLoading")}
						</p>
					) : (
						metrics && (
							<>
								<p className="mb-1 text-xs text-muted-foreground">
									{t("chat.metricsTitle")}
								</p>
								<dl className="space-y-0.5 text-xs">
									{rows.map(([label, value]) => (
										<div key={label} className="flex justify-between gap-2">
											<dt className="text-muted-foreground">{label}</dt>
											<dd className="tabular-nums">{value}</dd>
										</div>
									))}
								</dl>
							</>
						)
					)}
				</div>
			)}
		</div>
	);
}