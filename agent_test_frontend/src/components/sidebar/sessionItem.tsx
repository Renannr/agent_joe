import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { formatWhen } from "@/lib/format";
import type { SessionSummary } from "@/models/session";

interface SessionItemProps {
	session: SessionSummary;
	isActive: boolean;
	onSelect: (session: SessionSummary) => void;
	onDelete: (session: SessionSummary) => void;
}

/**
 * One session row. Delete confirmation is local state (colocation): the
 * first trash click asks inline; clicking "delete" removes the session.
 */
export default function SessionItem({
	session,
	isActive,
	onSelect,
	onDelete,
}: SessionItemProps) {
	const { t } = useTranslation();
	const [confirming, setConfirming] = useState(false);

	if (confirming) {
		return (
			<div className="px-3 py-2 rounded-lg bg-muted flex items-center justify-between gap-2">
				<span className="text-xs text-muted-foreground truncate">
					{t("sidebar.deleteConfirm", { name: session.name })}
				</span>
				<div className="flex gap-2 shrink-0">
					<button
						onClick={() => onDelete(session)}
						className="text-xs text-destructive hover:underline"
					>
						{t("sidebar.delete")}
					</button>
					<button
						onClick={() => setConfirming(false)}
						className="text-xs text-muted-foreground hover:underline"
					>
						{t("common.cancel")}
					</button>
				</div>
			</div>
		);
	}

	return (
		<div
			className={cn(
				"group rounded-lg transition-colors",
				isActive && "bg-muted",
			)}
		>
			<div className="flex items-baseline justify-between gap-2 px-3 py-2">
				<button
					onClick={() => onSelect(session)}
					className="min-w-0 flex-1 text-left"
				>
					<span className="block text-sm truncate">{session.name}</span>
					{session.preview && session.preview !== session.name && (
						<span className="block text-xs text-muted-foreground truncate">
							{session.preview}
						</span>
					)}
				</button>
				<span className="text-[10px] text-muted-foreground shrink-0 tabular-nums group-hover:hidden">
					{formatWhen(session.last_activity)}
				</span>
				<button
					onClick={() => setConfirming(true)}
					aria-label={t("sidebar.deleteAria", { name: session.name })}
					className="hidden shrink-0 text-muted-foreground hover:text-destructive group-hover:block"
				>
					<Trash2 size={13} />
				</button>
			</div>
		</div>
	);
}
