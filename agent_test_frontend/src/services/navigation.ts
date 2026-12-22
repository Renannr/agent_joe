const SESSION_PATH_RE = /^\/chat\/([^/]+)\/?$/;

/** /chat/<session_id> → session id; qualquer outro path = "novo chat". */
export function parseSessionId(
	pathname: string = window.location.pathname,
): string | null {
	const match = pathname.match(SESSION_PATH_RE);
	return match ? decodeURIComponent(match[1]) : null;
}

/** Espelha a sessão ativa na URL (chat compartilhável pelo link). */
export function pushChatRoute(sessionId: string): void {
	window.history.pushState(null, "", `/chat/${encodeURIComponent(sessionId)}`);
}

/** Volta para a raiz (novo chat). */
export function pushHomeRoute(): void {
	window.history.pushState(null, "", "/");
}
