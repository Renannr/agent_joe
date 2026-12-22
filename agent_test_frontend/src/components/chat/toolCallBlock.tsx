import { ChevronDown, Wrench } from "lucide-react";
import { useState } from "react";
import { describeTool, groupLabel, hasArgs, type ActionGroup } from "@/lib/actions";

/**
 * Elemento de ações: uma linha do tempo de passos (pensamento → chamadas).
 * Aberta por padrão enquanto a resposta é a atual (streaming ou última da
 * conversa) e colapsa sozinha quando ela deixa de ser a principal.
 *
 * View pura: a derivação dos grupos/labels vive em lib/actions.ts; aqui só
 * o estado efêmero de abertura/fechamento (dono deste componente).
 */
export default function ToolCallBlock({
	groups,
	shimmer,
	defaultOpen,
}: {
	groups: ActionGroup[];
	/** Quando true, há ação em execução agora — o cabeçalho ganha o shimmer. */
	shimmer?: boolean;
	/** Aberta enquanto a resposta for a principal da conversa. */
	defaultOpen?: boolean;
}) {
	const [open, setOpen] = useState(!!defaultOpen);
	const [openRows, setOpenRows] = useState<Set<string>>(new Set());
	const [openThoughts, setOpenThoughts] = useState<Set<number>>(new Set());

	// Segue o estado "resposta principal": abre enquanto é a atual e colapsa
	// quando a conversa passa adiante dela. Ajuste durante o render (e não em
	// effect) — evita a cascata de renders do setState no effect.
	const [prevDefaultOpen, setPrevDefaultOpen] = useState(defaultOpen);
	if (defaultOpen !== prevDefaultOpen) {
		setPrevDefaultOpen(defaultOpen);
		setOpen(!!defaultOpen);
	}

	if (!groups.length) return null;

	const n = groups.reduce(
		(acc, g) => acc + g.rows.reduce((a, r) => a + r.calls.length, 0),
		0,
	);

	const toggleRow = (key: string) =>
		setOpenRows((prev) => {
			const next = new Set(prev);
			if (next.has(key)) {
				next.delete(key);
			} else {
				next.add(key);
			}
			return next;
		});

	const toggleThought = (gi: number) =>
		setOpenThoughts((prev) => {
			const next = new Set(prev);
			if (next.has(gi)) {
				next.delete(gi);
			} else {
				next.add(gi);
			}
			return next;
		});

	return (
		// max-w-full: mesma razão da raiz dos blocos — sem clamp, o min-content
		// de um rótulo nowrap (truncate) dimensiona o elemento para além da linha.
		<div className="min-w-0 max-w-full">
			<button
				type="button"
				onClick={() => setOpen((v) => !v)}
				className="inline-flex items-center gap-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
			>
				<Wrench size={12} className="shrink-0" />
				<span className={shimmer ? "tool-shimmer" : ""}>
					{n} {n === 1 ? "ação" : "ações"}
				</span>
				{shimmer && (
					<span className="text-muted-foreground/60">· executando…</span>
				)}
				<ChevronDown
					size={12}
					className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
				/>
			</button>

			{open && (
				<div className="mt-2 flex w-full flex-col">
					{groups.map((g, gi) => {
						const isLast = gi === groups.length - 1;
						const thoughtOpen = openThoughts.has(gi);

						return (
							<div
								key={gi}
								className={`flex gap-2.5 ${isLast ? "" : "pb-2.5"}`}
							>
								{/* trilho: nó do passo + linha conectora */}
								<div
									className="flex shrink-0 flex-col items-center"
									aria-hidden="true"
								>
									<span
										className={`mt-1.25 h-1.5 w-1.5 shrink-0 rounded-full ${
											isLast && shimmer
												? "animate-pulse bg-foreground/80"
												: "bg-muted-foreground/60"
										}`}
									/>
									<span className="w-px flex-1 bg-border" />
								</div>

								{/* conteúdo do passo */}
								<div className="flex min-w-0 flex-1 flex-col gap-1">
									{g.thought && (
										<button
											type="button"
											onClick={() => toggleThought(gi)}
											className={`text-left text-xs italic leading-relaxed text-muted-foreground transition-colors hover:text-foreground ${
												thoughtOpen ? "" : "line-clamp-2"
											}`}
										>
											{g.thought}
										</button>
									)}

									{g.rows.map((r, ri) => {
										const key = `${gi}:${ri}`;
										const isOpen = openRows.has(key);

										return (
											<div key={ri} className="min-w-0">
												<button
													type="button"
													onClick={() => toggleRow(key)}
													className="group flex w-full items-center gap-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
												>
													<span className="min-w-0 truncate">
														{groupLabel(r)}
													</span>
													<ChevronDown
														size={12}
														className={`shrink-0 text-muted-foreground/60 transition-transform group-hover:text-foreground ${
															isOpen ? "rotate-180" : ""
														}`}
													/>
												</button>

												{isOpen && (
													<div className="mt-1 flex max-h-64 flex-col gap-2 overflow-y-auto border-l border-border/60 pl-2.5">
														{r.calls.map((tc, j) => (
															<div
																key={j}
																className={`min-w-0 ${
																	j > 0 ? "border-t border-border/60 pt-2" : ""
																}`}
															>
																{!r.sameTarget && (
																	<div className="text-[11px] leading-relaxed break-all text-foreground/80">
																		{describeTool(tc)}
																	</div>
																)}
																<pre className="text-[11px] leading-relaxed whitespace-pre-wrap break-all text-muted-foreground">
																	{hasArgs(tc)
																		? JSON.stringify(tc.arguments, null, 2)
																		: "(sem parâmetros)"}
																</pre>
															</div>
														))}
													</div>
												)}
											</div>
										);
									})}
								</div>
							</div>
						);
					})}
				</div>
			)}
		</div>
	);
}
