import { ChevronDown, Loader2, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { SessionSummary } from "@/models/session";
import SessionItem from "./sessionItem";
import SidebarControls from "./sidebarControls";

interface SessionsSidebarProps {
	sessions: SessionSummary[];
	/** Total sessions in the backend (same filter as the list). */
	total: number;
	activeId: string | null;
	loading: boolean;
	loadingMore: boolean;
	hasMore: boolean;
	error?: string | null;
	onSelect: (session: SessionSummary) => void;
	onNewChat: () => void;
	onDelete: (session: SessionSummary) => void;
	onLoadMore: () => void;
}

export default function SessionsSidebar({
	sessions,
	total,
	activeId,
	loading,
	loadingMore,
	hasMore,
	error,
	onSelect,
	onNewChat,
	onDelete,
	onLoadMore,
}: SessionsSidebarProps) {
	const { t } = useTranslation();
	const progress = Math.min(
		(sessions.length / Math.max(total, 1)) * 100,
		100,
	);
	return (
		<aside className="w-64 shrink-0 h-full border-r border-border flex flex-col bg-background shadow-[4px_0_12px_-4px_rgb(0_0_0/0.15)]">
			{/* Top row — new chat + theme/language controls */}
			<div className="h-14 px-3 flex items-center gap-2">
				<Button
					onClick={onNewChat}
					variant="outline"
					className="flex-1 justify-start gap-2 rounded-xl"
				>
					<Plus size={16} />
					{t("sidebar.newChat")}
				</Button>
				<SidebarControls />
			</div>

				{/* Loaded/total counter + progress — right below the new chat row */}
			{sessions.length > 0 && (
				<div className="px-4 pt-1 pb-2 select-none">
					<p className="text-[11px] tracking-wide text-muted-foreground">
						{t("sidebar.sessionCount", {
							loaded: sessions.length,
							total,
						})}
					</p>
					<div className="mt-2 h-0.5 rounded-full bg-muted overflow-hidden">
						<div
							className="h-full rounded-full bg-muted-foreground/40 transition-[width] duration-300"
							style={{ width: `${progress}%` }}
						/>
					</div>
				</div>
			)}

			<div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
				{error && (
					<p className="px-3 py-2 text-xs text-destructive">{error}</p>
				)}

				{loading && sessions.length === 0 && (
					<p className="px-3 py-2 text-xs text-muted-foreground select-none">
						{t("sidebar.loadingSessions")}
					</p>
				)}

				{!loading && sessions.length === 0 && !error && (
					<p className="px-3 py-2 text-xs text-muted-foreground select-none">
						{t("sidebar.emptySessions")}
					</p>
				)}

				{sessions.map((session) => (
					<SessionItem
						key={session.session_id}
						session={session}
						isActive={session.session_id === activeId}
						onSelect={onSelect}
						onDelete={onDelete}
					/>
				))}

				{hasMore && (
					<Button
						variant="ghost"
						size="sm"
						className="w-full mt-1 rounded-lg text-xs text-muted-foreground hover:text-foreground"
						onClick={onLoadMore}
						disabled={loadingMore}
					>
						{loadingMore ? (
							<Loader2 size={13} className="animate-spin" />
						) : (
							<ChevronDown size={13} />
						)}
						{t("sidebar.loadMore")}
					</Button>
				)}
			</div>

		</aside>
	);
}