import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { type ToolCall } from "@/hooks/useChat";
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

interface ToolGroup {
	toolName: string;
	calls: ToolCall[];
	sameTarget: boolean;
}

/** Agrupa chamadas consecutivas da mesma tool num único item da fila. */
function buildGroups(toolCalls: ToolCall[]): ToolGroup[] {
	const groups: ToolGroup[] = [];
	for (const tc of toolCalls) {
		const last = groups[groups.length - 1];
		if (last && last.toolName === tc.tool_name) {
			last.calls.push(tc);
		} else {
			groups.push({ toolName: tc.tool_name, calls: [tc], sameTarget: false });
		}
	}
	for (const g of groups) {
		const targets = g.calls.map((c) => {
			const t = targetOf(c);
			return t === undefined ? null : normalizeTarget(t);
		});
		g.sameTarget =
			targets.every((t) => t !== null) && targets.every((t) => t === targets[0]);
	}
	return groups;
}

function pluralLabel(toolName: string, n: number): string {
	const entry = LABELS[toolName];
	const tpl = entry ? entry.plural : FALLBACK.plural;
	if (tpl) return tpl.replace("{n}", String(n));
	return `${n} chamadas de ${toolName}`;
}

function groupLabel(g: ToolGroup): string {
	const n = g.calls.length;
	if (n === 1) return describeTool(g.calls[0]);
	if (g.sameTarget && targetOf(g.calls[0]) !== undefined) {
		return `${describeTool(g.calls[0])} ×${n}`;
	}
	return pluralLabel(g.toolName, n);
}

function hasArgs(tc: ToolCall): boolean {
	return !!tc.arguments && Object.keys(tc.arguments).length > 0;
}

export default function ToolCallBlock({
	toolCalls,
	shimmer,
}: {
	toolCalls: ToolCall[];
	/** Quando true, o último item da fila está em execução e ganha o shimmer. */
	shimmer?: boolean;
}) {
	const [openIdx, setOpenIdx] = useState<Set<number>>(new Set());
	if (!toolCalls.length) return null;

	const groups = buildGroups(toolCalls);

	const toggle = (i: number) =>
		setOpenIdx((prev) => {
			const next = new Set(prev);
			if (next.has(i)) {
				next.delete(i);
			} else {
				next.add(i);
			}
			return next;
		});

	return (
		<div className="mb-1.5 flex w-full flex-col">
			{groups.map((g, i) => {
				const open = openIdx.has(i);
				const isLast = i === groups.length - 1;
				const showLine = !isLast || open;

				return (
					<div key={i} className="flex gap-2">
						{/* trilho: nó + linha conectora */}
						<div className="flex flex-col items-center" aria-hidden="true">
							<span
								className={`mt-1 h-2 w-2 shrink-0 rounded-full border ${
									open
										? "border-foreground bg-foreground/20"
										: "border-muted-foreground/60"
								}`}
							/>
							{showLine && <span className="w-px flex-1 bg-border" />}
						</div>

						{/* conteúdo */}
						<div className={`min-w-0 flex-1 ${isLast ? "" : "pb-1"}`}>
							<button
								type="button"
								onClick={() => toggle(i)}
								className="group flex w-full items-center gap-1.5 text-left text-xs font-mono text-muted-foreground transition-colors hover:text-foreground"
							>
								<span
									className={`min-w-0 flex-1 truncate ${
										shimmer && isLast ? "tool-shimmer" : ""
									}`}
								>
									{groupLabel(g)}
								</span>
								<ChevronDown
									size={12}
									className={`shrink-0 text-muted-foreground/60 transition-transform group-hover:text-foreground ${
										open ? "rotate-180" : ""
									}`}
								/>
							</button>

							{open &&
								(g.calls.length === 1 ? (
									<pre className="mt-1 max-h-64 overflow-y-auto rounded border border-border bg-muted/30 px-2 py-1.5 text-[11px] leading-relaxed whitespace-pre-wrap break-all text-muted-foreground">
										{hasArgs(g.calls[0])
											? JSON.stringify(g.calls[0].arguments, null, 2)
											: "(sem parâmetros)"}
									</pre>
								) : (
									<div className="mt-1 flex max-h-64 flex-col gap-2 overflow-y-auto rounded border border-border bg-muted/30 px-2 py-1.5">
										{g.calls.map((tc, j) => (
											<div
												key={j}
												className={`min-w-0 ${
													j > 0 ? "border-t border-border/60 pt-2" : ""
												}`}
											>
												{!g.sameTarget && (
													<div className="text-[11px] font-mono leading-relaxed break-all text-foreground/80">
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
								))}
						</div>
					</div>
				);
			})}
		</div>
	);
}