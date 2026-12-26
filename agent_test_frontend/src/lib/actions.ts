import i18n from "@/i18n";
import type { MessageBlock, ToolCall } from "@/models/chat";
import toolLabels from "@/shared/toolLabels.json";

/** Tool metadata: structure in shared/toolLabels.json, names in i18n (`tools.*`). */
interface ToolLabelEntry {
	targetKeys?: string[];
	sep?: string;
	before?: string;
	after?: string;
}

const LABELS = toolLabels as Record<string, ToolLabelEntry | undefined>;

function toolLabel(toolName: string): string {
	const key = `tools.${toolName}.label`;
	return i18n.exists(key) ? i18n.t(key) : i18n.t("tools.*.label");
}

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

/** Cap on target length: long values would blow the column width. */
const TARGET_MAX_LEN = 64;

function capTarget(target: string): string {
	return target.length > TARGET_MAX_LEN
		? `${target.slice(0, TARGET_MAX_LEN).trimEnd()}…`
		: target;
}

/** Display name of a call: label + target (when there is one). */
export function describeTool(tc: ToolCall): string {
	const entry = LABELS[tc.tool_name];
	const target = entry?.targetKeys
		? firstStringArg(tc.arguments, entry.targetKeys)
		: undefined;
	if (target === undefined) {
		const emptyKey = `tools.${tc.tool_name}.emptyLabel`;
		return i18n.exists(emptyKey) ? i18n.t(emptyKey) : toolLabel(tc.tool_name);
	}
	const wrapped = `${entry?.before ?? ""}${capTarget(target)}${entry?.after ?? ""}`;
	return `${toolLabel(tc.tool_name)}${entry?.sep ?? " "}${wrapped}`;
}

/** Main target of the tool (path/URL/pattern), or undefined. */
function targetOf(tc: ToolCall): string | undefined {
	const entry = LABELS[tc.tool_name];
	if (!entry?.targetKeys) return undefined;
	return firstStringArg(tc.arguments, entry.targetKeys);
}

/**
 * Normalize a target for equivalence: strips drive, slashes, project
 * prefixes and casing — equivalent paths compare equal.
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

/** One timeline row: consecutive calls of the same tool, merged. */
export interface ActionRow {
	toolName: string;
	calls: ToolCall[];
	sameTarget: boolean;
}

/** One timeline step: the thought and the calls it motivated. */
export interface ActionGroup {
	thought?: string;
	rows: ActionRow[];
}

/**
 * Build the actions timeline: each tool-call group becomes a step carrying
 * the thought that preceded it; consecutive same-tool calls merge into a row.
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
	const key = `tools.${toolName}.plural`;
	if (i18n.exists(key, { count: n })) return i18n.t(key, { count: n });
	return i18n.t("tools.genericCalls", { count: n, tool: toolName });
}

/** Row label (singular, ×n for same target, or plural). */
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

/** What a message's "actions" element needs to render. */
export interface MessageActions {
	groups: ActionGroup[];
	/** Index of the first tool_call_group block — where the element sits. */
	firstToolIdx: number;
	/** A call is running now (stream ending in tool_call_group). */
	shimmer: boolean;
}

/** Pure derivation: message blocks → what the "actions" element shows. */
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