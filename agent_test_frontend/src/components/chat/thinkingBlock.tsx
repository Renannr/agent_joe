import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export default function ThinkingBlock({
	content,
	isStreaming,
}: {
	content: string;
	isStreaming?: boolean;
}) {
	const { t } = useTranslation();
	const [open, setOpen] = useState(false);
	if (!content) return null;
	return (
		<div className="mb-1.5 min-w-0">
			<button
				onClick={() => setOpen((o) => !o)}
				className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors font-mono"
			>
				{open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
				{isStreaming ? t("chat.thinking") : t("chat.thought")}
			</button>
			{open && (
				<p className="mt-1 text-xs text-muted-foreground font-mono leading-relaxed whitespace-pre-wrap wrap-anywhere border-l border-border pl-2">
					{content}
				</p>
			)}
		</div>
	);
}
