import { useChatStore } from "@/stores/chatStore";
import { useSessionsStore } from "@/stores/sessionsStore";
import { useThemeStore } from "@/stores/themeStore";
import { useChatSession } from "@/hooks/useChatSession";
import SessionsSidebar from "@/components/sidebar/sessionsSidebar";
import ChatHeader from "@/components/chat/chatHeader";
import MessageList from "@/components/chat/messageList";
import ChatInput from "@/components/chat/chatInput";

/**
 * Página de chat — agregadora: junta os stores (chat, sessões, tema) e a
 * orquestração (useChatSession) e compõe os componentes de view. Toda a
 * lógica vive fora daqui; os componentes só renderizam.
 */
export default function ChatPage() {
	const messages = useChatStore((s) => s.messages);
	const isLoading = useChatStore((s) => s.isLoading);
	const sessionId = useChatStore((s) => s.sessionId);
	const sessions = useSessionsStore((s) => s.sessions);
	const sessionsLoading = useSessionsStore((s) => s.loading);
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
				activeId={sessionId}
				loading={sessionsLoading}
				error={historyError}
				onSelect={(session) => openSession(session.session_id)}
				onNewChat={newChat}
				onDelete={deleteSession}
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
