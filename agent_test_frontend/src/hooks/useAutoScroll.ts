import { useEffect, useRef } from "react";

/** Distância (px) do fim da lista que ainda conta como "colado no fundo". */
const STICK_THRESHOLD_PX = 80;

/**
 * Mantém a lista de mensagens colada no fim enquanto o usuário está lá.
 * O ref aponta para o container com overflow; o efeito roda a cada mudança
 * de `dep` (lista de mensagens) e rola para o fim.
 *
 * Durante o streaming o scroll é instantâneo: uma animação smooth
 * reiniciada a cada token não avança (cada restart recomeça a easing do
 * zero, e o scrollTop fica parado até o fim do stream). Fora do streaming
 * o scroll é suave. Se o usuário sobe para ler o histórico, o
 * acompanhamento pausa até ele voltar ao fim.
 */
export function useAutoScroll(dep: unknown, isStreaming?: boolean) {
	const ref = useRef<HTMLDivElement>(null);
	const stickRef = useRef(true);

	// Acompanha o scroll do usuário para saber se ele está perto do fim.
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