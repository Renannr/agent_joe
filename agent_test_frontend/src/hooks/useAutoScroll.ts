import { useEffect, useRef } from "react";

/** Distance (px) from the list end that still counts as "stuck to bottom". */
const STICK_THRESHOLD_PX = 80;

/**
 * Keeps the message list pinned to the end while the user is there. During
 * streaming the scroll is instant; smooth otherwise (see below).
 */
export function useAutoScroll(dep: unknown, isStreaming?: boolean) {
	const ref = useRef<HTMLDivElement>(null);
	const stickRef = useRef(true);

	// Track the user's scroll to know whether they are near the end.
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const onScroll = () => {
			stickRef.current =
				el.scrollHeight - el.scrollTop - el.clientHeight <
				STICK_THRESHOLD_PX;
		};
		el.addEventListener("scroll", onScroll, { passive: true });
		return () => el.removeEventListener("scroll", onScroll);
	}, []);

	useEffect(() => {
		const el = ref.current;
		if (!el || !stickRef.current) return;
		if (isStreaming) {
			el.scrollTop = el.scrollHeight;
		} else {
			el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
		}
	}, [dep, isStreaming]);

	return ref;
}