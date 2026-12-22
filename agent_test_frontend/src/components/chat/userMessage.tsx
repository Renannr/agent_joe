import { memo } from "react";

interface UserMessageProps {
	content: string;
}

/** Bolha escura à direita — exclusiva das mensagens do usuário. */
function UserMessage({ content }: UserMessageProps) {
	return (
		<div className="rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere min-w-0 bg-primary text-primary-foreground">
			{content}
		</div>
	);
}

export default memo(UserMessage);
