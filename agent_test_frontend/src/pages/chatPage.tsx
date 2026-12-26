import { useChatStore } from "@/stores/chatStore";
import { useSessionsStore } from "@/stores/sessionsStore";
import { useThemeStore } from "@/stores/themeStore";
import { useChatSession } from "@/hooks/useChatSession";
import SessionsSidebar from "@/components/sidebar/sessionsSidebar";
import ChatHeader from "@/components/chat/chatHeader";
import MessageList from "@/components/chat/messageList";
import ChatInput from "@/components/chat/chatInput";

/**
 * Chat page — aggregator: joins the stores and orchestration (useChatSession)
 * and composes the view components; all logic lives outside.
 */
export default function ChatPage() {
	const messages = useChatStore((s) => s.messages);
	const isLoading = useChatStore((s) => s.isLoading);
	const sessionId = useChatStore((s) => s.sessionId);
	const sessions = useSessionsStore((s) => s.sessions);
	const sessionsTotal = useSessionsStore((s) => s.total);
	const sessionsLoading = useSessionsStore((s) => s.loading);
	const sessionsLoadingMore = useSessionsStore((s) => s.loadingMore);
	const sessionsHasMore = useSessionsStore((s) => s.hasMore);
	const loadMoreSessions = useSessionsStore((s) => s.loadMore);
	const theme = useThemeStore((s) => s.theme);
	const setTheme = useThemeStore((s) => s.setTheme);

	const {
		historyError,
		openSession,
		newChat,
		deleteSession,
		send,
		continueWithInput,
		cancelUserInput,
		resolveApproval,
		stop,
	} = useChatSession();

	return (
		<div className="flex h-svh bg-background text-foreground font-mono">
			<SessionsSidebar
				sessions={sessions}
				total={sessionsTotal}
				activeId={sessionId}
				loading={sessionsLoading}
				loadingMore={sessionsLoadingMore}
				hasMore={sessionsHasMore}
				error={historyError}
				onSelect={(session) => openSession(session.session_id)}
				onNewChat={newChat}
				onDelete={deleteSession}
				onLoadMore={loadMoreSessions}
			/>

			<div className="flex flex-col flex-1 min-w-0">
				<ChatHeader theme={theme} onThemeChange={setTheme} />

				<MessageList
					messages={messages}
					isLoading={isLoading}
					onUserInputSubmit={continueWithInput}
					onUserInputCancel={cancelUserInput}
					onApprovalResolve={resolveApproval}
				/>

				<ChatInput isLoading={isLoading} onSend={send} onStop={stop} />
			</div>
		</div>
	);
}
