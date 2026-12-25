import { useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export default function ChatInput({
	isLoading,
	onSend,
	onStop,
}: {
	isLoading: boolean;
	onSend: (text: string) => void;
	onStop: () => void;
}) {
	const { t } = useTranslation();
	const [input, setInput] = useState("");

	const submit = () => {
		onSend(input);
		setInput("");
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			submit();
		}
	};

	return (
		<div className="border-t border-border bg-background px-4 py-4">
			<div className="max-w-2xl mx-auto flex gap-2 items-end">
				<Textarea
					value={input}
					onChange={(e) => setInput(e.target.value)}
					onKeyDown={handleKeyDown}
					placeholder={t("chat.inputPlaceholder")}
					rows={1}
					className={cn(
						"resize-none font-mono text-sm rounded-xl",
						"min-h-10.5 max-h-40 overflow-y-auto",
					)}
				/>
				{isLoading ? (
					<Button
						onClick={onStop}
						size="icon"
						variant="outline"
						className="shrink-0 rounded-xl text-muted-foreground"
					>
						<Square size={16} />
					</Button>
				) : (
					<Button
						onClick={submit}
						disabled={!input.trim()}
						size="icon"
						variant="secondary"
						className="shrink-0 rounded-xl"
					>
						<ArrowUp size={16} />
					</Button>
				)}
			</div>
		</div>
	);
}
