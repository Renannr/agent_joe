import { useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * Barra de envio. O rascunho do texto é estado local (a dona é esta
 * componente) — limpo após cada envio, sem subir para a página.
 */
export default function ChatInput({
	isLoading,
	onSend,
	onStop,
}: {
	isLoading: boolean;
	onSend: (text: string) => void;
	onStop: () => void;
}) {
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
					placeholder="Digite uma mensagem..."
					rows={1}
					className={cn(
						"resize-none font-mono text-sm rounded-xl",
						"min-h-[42px] max-h-40 overflow-y-auto",
					)}
				/>
				{isLoading ? (
					<Button
						onClick={onStop}
						size="icon"
						variant="outline"
						className="shrink-0 border-zinc-700 bg-zinc-900 hover:bg-muted text-zinc-300 rounded-xl"
					>
						<Square size={16} />
					</Button>
				) : (
					<Button
						onClick={submit}
						disabled={!input.trim()}
						size="icon"
						className="shrink-0 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 rounded-xl"
					>
						<ArrowUp size={16} />
					</Button>
				)}
			</div>
		</div>
	);
}
