import { ChevronDown, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { type MessageBlock, type ToolCall } from "@/hooks/useChat";
import toolLabels from "./toolLabels.json";

/**
 * O de-para tool → nome de exibição vive em `toolLabels.json`. Para cada tool:
 *
 *   label        nome base exibido na fila (obrigatório)
 *   emptyLabel   nome quando a tool não tem alvo nos arguments (opcional)
 *   targetKeys   chaves de `arguments` que guardam o alvo — caminho, url, padrão…
 *                (opcional; usado na descrição e no agrupamento por alvo igual)
 *   sep          separador entre label e alvo (opcional, padrão " ")
 *   before/after envolve o alvo, ex. aspas em grep (opcional)
 *   plural       template plural com {n} (opcional; sem ele: "{n} chamadas de <tool>")
 *
 * A chave `"*"` é o fallback: tools não cadastradas no JSON caem num nome
 * genérico ("executando ferramenta").
 */
interface ToolLabelEntry {
	label: string;
	emptyLabel?: string;
	targetKeys?: string[];
	sep?: string;
	before?: string;
	after?: string;
	plural?: string;
}

const LABELS = toolLabels as Record<string, ToolLabelEntry | undefined>;

const FALLBACK: ToolLabelEntry = LABELS["*"] ?? {
	label: "executando ferramenta",
	plural: "executando ferramenta {n} vezes",
};

function firstStringArg(
	args: Record<string, unknown> | undefined,
	keys: string[],
): string | undefined {
	if (!args) return undefined;
	for (const key of keys) {
		const value = args[key];
		if (typeof value === "string" && value.trim()) return value.trim();
	}
	return undefined;
}

function describeTool(tc: ToolCall): string {
	const entry = LABELS[tc.tool_name] ?? FALLBACK;
	const target = entry.targetKeys
		? firstStringArg(tc.arguments, entry.targetKeys)
		: undefined;
	if (target === undefined) return entry.emptyLabel ?? entry.label;
	const wrapped = `${entry.before ?? ""}${target}${entry.after ?? ""}`;
	return `${entry.label}${entry.sep ?? " "}${wrapped}`;
}

/** Alvo principal da tool (caminho/URL/padrão), ou undefined quando não há. */
function targetOf(tc: ToolCall): string | undefined {
	const entry = LABELS[tc.tool_name];
	if (!entry?.targetKeys) return undefined;
	return firstStringArg(tc.arguments, entry.targetKeys);
}

/**
 * Normaliza um alvo pra comparar chamadas equivalentes: removes drive,
 * barras, prefixos do projeto e casing — "src/x.py", "agent_test_backend/src/x.py"
 * e "E:\projetos\agents_test\agent_test_backend\src\x.py" viram a mesma coisa.
 */
function normalizeTarget(raw: string): string {
	let s = raw.replace(/\\/g, "/").trim().toLowerCase();
	s = s.replace(/^[a-z]:\//, "");
	s = s.replace(/^\/+/, "");
	s = s.replace(/^(?:projetos\/)?agents_test\//, "");
	s = s.replace(/^(?:agent_test_backend|agent_test_frontend)\//, "");
	s = s.replace(/\/+$/, "");
	return s;
}

/** Uma linha da fila: chamadas consecutivas da mesma tool, já fundidas. */
export interface ActionRow {
	toolName: string;
	calls: ToolCall[];
	sameTarget: boolean;
}

/** Um passo da linha do tempo: o pensamento e as chamadas que o motivaram. */
export interface ActionGroup {
	thought?: string;
	rows: ActionRow[];
}

/**
 * Monta a linha do tempo de ações: cada grupo de tool calls vira um passo
 * (um nó no trilho) carregando o pensamento que o precedeu; chamadas
 * consecutivas da mesma tool fundem numa linha dentro do passo. O
 * raciocínio viaja junto da ação em vez de virar linhas soltas
 * espalhadas pela conversa — e a mesma citação nunca se repete.
 */
export function buildActionGroups(blocks: MessageBlock[]): ActionGroup[] {
	const groups: ActionGroup[] = [];
	for (let i = 0; i < blocks.length; i++) {
		const b = blocks[i];
		if (b.type !== "tool_call_group") continue;
		const prev = blocks[i - 1];
		const thought = prev?.type === "thinking" ? prev.content : undefined;
		const rows: ActionRow[] = [];
		for (const tc of b.tools) {
			const last = rows[rows.length - 1];
			if (last && last.toolName === tc.tool_name) {
				last.calls.push(tc);
			} else {
				rows.push({ toolName: tc.tool_name, calls: [tc], sameTarget: false });
			}
		}
		if (rows.length) groups.push({ thought, rows });
	}
	for (const g of groups) {
		for (const r of g.rows) {
			const targets = r.calls.map((c) => {
				const t = targetOf(c);
				return t === undefined ? null : normalizeTarget(t);
			});
			r.sameTarget =
				targets.every((t) => t !== null) && targets.every((t) => t === targets[0]);
		}
	}
	return groups;
}

function pluralLabel(toolName: string, n: number): string {
	const entry = LABELS[toolName];
	const tpl = entry ? entry.plural : FALLBACK.plural;
	if (tpl) return tpl.replace("{n}", String(n));
	return `${n} chamadas de ${toolName}`;
}

function groupLabel(r: ActionRow): string {
	const n = r.calls.length;
	if (n === 1) return describeTool(r.calls[0]);
	if (r.sameTarget && targetOf(r.calls[0]) !== undefined) {
		return `${describeTool(r.calls[0])} ×${n}`;
	}
	return pluralLabel(r.toolName, n);
}

function hasArgs(tc: ToolCall): boolean {
	return !!tc.arguments && Object.keys(tc.arguments).length > 0;
}

/**
 * Elemento de ações: uma linha do tempo de passos (pensamento → chamadas).
 * Aberta por padrão enquanto a resposta é a atual (streaming ou última da
 * conversa) e colapsa sozinha quando ela deixa de ser a principal; o cabeçalho
 * é uma linha discreta, não um selo colado no texto.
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
	// quando a conversa passa adiante dela.
	useEffect(() => {
		setOpen(!!defaultOpen);
	}, [defaultOpen]);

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
		<div className="min-w-0">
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
										className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${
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