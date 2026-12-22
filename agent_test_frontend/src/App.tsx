import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@/hooks/useChat";
import { useSessions, type SessionSummary } from "@/hooks/useSessions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowUp, Moon, Square, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import MessageBlocks from "./components/messageBlock";
import SessionsSidebar from "./components/sessionsSidebar";

function useTheme() {
	const [dark, setDark] = useState(() => {
		return document.documentElement.classList.contains("dark");
	});

	const toggle = () => {
		const isDark = !dark;
		document.documentElement.classList.toggle("dark", isDark);
		setDark(isDark);
	};

	return { dark, toggle };
}

// /chat/<session_id> → session id; qualquer outro path = "novo chat".
const SESSION_PATH_RE = /^\/chat\/([^/]+)\/?$/;

function parseSessionFromPath(): string | null {
	const match = window.location.pathname.match(SESSION_PATH_RE);
	return match ? decodeURIComponent(match[1]) : null;
}

export default function App() {
	const {
		messages,
		isLoading,
		sendMessage,
		continueWithInput,
		stop,
		sessionId,
		newSession,
		loadSession,
	} = useChat();
	const { sessions, loading: sessionsLoading, refresh, fetchHistory, deleteSession } =
		useSessions();
	const { dark, toggle } = useTheme();
	const [input, setInput] = useState("");
	const [historyError, setHistoryError] = useState<string | null>(null);
	const bottomRef = useRef<HTMLDivElement>(null);
	const wasLoading = useRef(false);

	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages]);

	// Ao terminar um stream a lista pode ter ganhado uma sessão nova
	// (primeira mensagem de um chat novo) — atualiza a sidebar.
	useEffect(() => {
		if (wasLoading.current && !isLoading) refresh();
		wasLoading.current = isLoading;
	}, [isLoading, refresh]);

	const handleSend = () => {
		sendMessage(input);
		setInput("");
		// Chat novo: espelha o id da sessão na URL no primeiro envio,
		// pra conversa poder ser compartilhada pelo link.
		if (!parseSessionFromPath()) {
			window.history.pushState(null, "", `/chat/${sessionId}`);
		}
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			handleSend();
		}
	};

	const handleUserInputCancel = (msgId: string, blockIndex: number) => {
		// Envia fields vazios — agno trata como cancelamento
		continueWithInput(msgId, blockIndex, {});
	};

	// Troca o chat para a sessão e espelha o id na URL.
	// skipUrl=true quando a navegação já veio da URL (popstate/mount) —
	// aí pushState só poluiria o histórico com entrada duplicada.
	const openSession = useCallback(
		async (id: string, skipUrl = false) => {
			if (id === sessionId) return;
			if (isLoading) stop();
			setHistoryError(null);
			try {
				const history = await fetchHistory(id);
				loadSession(id, history);
				if (!skipUrl) {
					window.history.pushState(null, "", `/chat/${encodeURIComponent(id)}`);
				}
			} catch {
				setHistoryError("Não foi possível carregar a sessão.");
			}
		},
		[sessionId, isLoading, stop, fetchHistory, loadSession],
	);

	const handleSelectSession = (session: SessionSummary) => {
		openSession(session.session_id);
	};

	const handleNewChat = () => {
		setHistoryError(null);
		newSession();
		window.history.pushState(null, "", "/");
	};

	// Num load fresco, restaura a sessão da URL (/chat/<id>).
	// Guard de ref: StrictMode roda o efeito duas vezes em dev.
	const mountDone = useRef(false);
	useEffect(() => {
		if (mountDone.current) return;
		mountDone.current = true;
		const id = parseSessionFromPath();
		if (id) openSession(id, true);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Voltar/avançar do navegador seguem as mesmas regras da sidebar.
	useEffect(() => {
		const onPop = () => {
			const id = parseSessionFromPath();
			if (id) {
				openSession(id, true);
			} else {
				setHistoryError(null);
				newSession();
			}
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, [openSession, newSession]);

	const handleDeleteSession = async (session: SessionSummary) => {
		setHistoryError(null);
		try {
			await deleteSession(session.session_id);
			// Se era a sessão aberta, limpa o chat e começa uma nova.
			if (session.session_id === sessionId) {
				newSession();
				window.history.pushState(null, "", "/");
			}
			await refresh();
		} catch {
			setHistoryError("Não foi possível excluir a sessão.");
		}
	};

	// A última mensagem do agente é a "principal" da conversa: enquanto ela
	// não passa a ter nada depois (nova mensagem, nova resposta), o elemento
	// de ações fica expandido por padrão.
	const lastAgentIdx = messages.reduce(
		(acc, m, i) => (m.role === "agent" ? i : acc),
		-1,
	);

	return (
		<div className="flex h-svh bg-background text-foreground font-mono">
			<SessionsSidebar
				sessions={sessions}
				activeId={sessionId}
				loading={sessionsLoading}
				error={historyError}
				onSelect={handleSelectSession}
				onNewChat={handleNewChat}
				onDelete={handleDeleteSession}
			/>

			<div className="flex flex-col flex-1 min-w-0">
				{/* Header — mesma altura do header da sidebar (h-14) */}
				<div className="flex justify-end items-center h-14 px-4 border-b border-border">
					<Button
						onClick={toggle}
						size="icon"
						variant="ghost"
						className="text-zinc-400 hover:text-foreground hover:bg-muted"
					>
						{dark ? <Sun size={16} /> : <Moon size={16} />}
					</Button>
				</div>

				{/* Messages area */}
				<div className="flex-1 overflow-y-auto px-4 py-6">
					<div className="max-w-3xl mx-auto flex flex-col gap-4">
						{messages.length === 0 && (
							<p className="text-center text-muted-foreground text-sm mt-24 select-none">
								nenhuma mensagem ainda
							</p>
						)}

						{messages.map((msg, i) => (
							<div
								key={msg.id}
								className={cn(
									"flex flex-col max-w-[80%] min-w-0",
									msg.role === "user"
										? "self-end items-end"
										: "self-start items-start",
								)}
							>
								{msg.role === "user" ? (
									<div className="rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] min-w-0 bg-primary text-primary-foreground">
										{msg.blocks[0]?.type === "response"
											? msg.blocks[0].content
											: ""}
									</div>
								) : (
									<MessageBlocks
										blocks={msg.blocks}
										isStreaming={msg.isStreaming}
										msgId={msg.id}
										isLatestAgent={i === lastAgentIdx}
										onUserInputSubmit={continueWithInput}
										onUserInputCancel={handleUserInputCancel}
									/>
								)}
							</div>
						))}

						<div ref={bottomRef} />
					</div>
				</div>

				{/* Input bar */}
				<div className="border-t border-border bg-background px-4 py-4">
					<div className="max-w-2xl mx-auto flex gap-2 items-end">
						<Textarea
							value={input}
							onChange={(e) => setInput(e.target.value)}
							onKeyDown={handleKeyDown}
							placeholder="Digite uma mensagem..."
							rows={1}
							className={cn(
								"resize-none font-mono text-sm rounded-xl",
								"min-h-[42px] max-h-40 overflow-y-auto",
							)}
						/>
						{isLoading ? (
							<Button
								onClick={stop}
								size="icon"
								variant="outline"
								className="shrink-0 border-zinc-700 bg-zinc-900 hover:bg-muted text-zinc-300 rounded-xl"
							>
								<Square size={16} />
							</Button>
						) : (
							<Button
								onClick={handleSend}
								disabled={!input.trim()}
								size="icon"
								className="shrink-0 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 rounded-xl"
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