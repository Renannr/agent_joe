import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Header do chat — mesma altura do header da sidebar (h-14). */
export default function ChatHeader({
	dark,
	onToggle,
}: {
	dark: boolean;
	onToggle: () => void;
}) {
	return (
		<div className="flex justify-end items-center h-14 px-4 border-b border-border">
			<Button
				onClick={onToggle}
				size="icon"
				variant="ghost"
				className="text-zinc-400 hover:text-foreground hover:bg-muted"
			>
				{dark ? <Sun size={16} /> : <Moon size={16} />}
			</Button>
		</div>
	);
}
