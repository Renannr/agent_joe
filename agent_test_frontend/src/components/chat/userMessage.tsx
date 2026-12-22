interface UserMessageProps {
	content: string;
}

/** Bolha escura à direita — exclusiva das mensagens do usuário. */
export default function UserMessage({ content }: UserMessageProps) {
	return (
		<div className="rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] min-w-0 bg-primary text-primary-foreground">
			{content}
		</div>
	);
}
