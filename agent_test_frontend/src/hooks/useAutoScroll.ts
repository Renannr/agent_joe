import { useEffect, useRef } from "react";

/** Mantém um sentinel no fim da lista visível (scroll suave a cada update). */
export function useAutoScroll(dep: unknown) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		ref.current?.scrollIntoView({ behavior: "smooth" });
	}, [dep]);
	return ref;
}
