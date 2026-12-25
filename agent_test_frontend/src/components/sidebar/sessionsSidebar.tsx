import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { SessionSummary } from "@/models/session";
import SessionItem from "./sessionItem";

interface SessionsSidebarProps {
	sessions: SessionSummary[];
	activeId: string | null;
	loading: boolean;
	error?: string | null;
	onSelect: (session: SessionSummary) => void;
	onNewChat: () => void;
	onDelete: (session: SessionSummary) => void;
}

export default function SessionsSidebar({
	sessions,
	activeId,
	loading,
	error,
	onSelect,
	onNewChat,
	onDelete,
}: SessionsSidebarProps) {
	const { t } = useTranslation();
	return (
		<aside className="w-64 shrink-0 h-full border-r border-border flex flex-col bg-background">
			{/* Header — same height as the chat header (h-14) */}
			<div className="h-14 px-3 flex items-center border-b border-border">
				<Button
					onClick={onNewChat}
					variant="outline"
					className="w-full justify-start gap-2 rounded-xl"
				>
					<Plus size={16} />
					{t("sidebar.newChat")}
				</Button>
			</div>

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
			</div>
		</aside>
	);
}
