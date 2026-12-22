import type { MessageBlock, ToolCall } from "@/models/chat";
import toolLabels from "@/shared/toolLabels.json";

/**
 * O de-para tool → nome de exibição vive em `data/toolLabels.json`. Para cada tool:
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

/**
 * Teto de exibição do alvo: valores longos (ex. conteúdo salvo na memória)
 * virariam um rótulo nowrap gigante que estoura a largura da coluna.
 */
const TARGET_MAX_LEN = 64;

function capTarget(target: string): string {
	return target.length > TARGET_MAX_LEN
		? `${target.slice(0, TARGET_MAX_LEN).trimEnd()}…`
		: target;
}

/** Nome de exibição de uma chamada: label + alvo (quando houver). */
export function describeTool(tc: ToolCall): string {
	const entry = LABELS[tc.tool_name] ?? FALLBACK;
	const target = entry.targetKeys
		? firstStringArg(tc.arguments, entry.targetKeys)
		: undefined;
	if (target === undefined) return entry.emptyLabel ?? entry.label;
	const wrapped = `${entry.before ?? ""}${capTarget(target)}${entry.after ?? ""}`;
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

/** Rótulo de uma linha da fila (singular, ×n por alvo igual, ou plural). */
export function groupLabel(r: ActionRow): string {
	const n = r.calls.length;
	if (n === 1) return describeTool(r.calls[0]);
	if (r.sameTarget && targetOf(r.calls[0]) !== undefined) {
		return `${describeTool(r.calls[0])} ×${n}`;
	}
	return pluralLabel(r.toolName, n);
}

export function hasArgs(tc: ToolCall): boolean {
	return !!tc.arguments && Object.keys(tc.arguments).length > 0;
}

/** O que o elemento "ações" de uma mensagem precisa renderizar. */
export interface MessageActions {
	groups: ActionGroup[];
	/** Índice do primeiro bloco tool_call_group — onde o elemento fica posicionado. */
	firstToolIdx: number;
	/** Há chamada em execução agora (streaming terminando em tool_call_group). */
	shimmer: boolean;
}

/** Derivação pura: blocos da mensagem → o que o elemento "ações" mostra. */
export function getMessageActions(
	blocks: MessageBlock[],
	isStreaming?: boolean,
): MessageActions {
	const groups = buildActionGroups(blocks);
	const firstToolIdx = blocks.findIndex((b) => b.type === "tool_call_group");
	const shimmer =
		!!isStreaming && blocks[blocks.length - 1]?.type === "tool_call_group";
	return { groups, firstToolIdx, shimmer };
}
