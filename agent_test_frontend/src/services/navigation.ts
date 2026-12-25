const SESSION_PATH_RE = /^\/chat\/([^/]+)\/?$/;

/** /chat/<session_id> → session id; any other path = "new chat". */
export function parseSessionId(
	pathname: string = window.location.pathname,
): string | null {
	const match = pathname.match(SESSION_PATH_RE);
	return match ? decodeURIComponent(match[1]) : null;
}

/** Mirror the active session in the URL (chat shareable by link). */
export function pushChatRoute(sessionId: string): void {
	window.history.pushState(null, "", `/chat/${encodeURIComponent(sessionId)}`);
}

/** Back to root (new chat). */
export function pushHomeRoute(): void {
	window.history.pushState(null, "", "/");
}
