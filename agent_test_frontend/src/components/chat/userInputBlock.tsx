import { useState } from "react";
import { ArrowUp, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { UserInputField } from "@/models/chat";

const BOOL_OPTIONS = [
	{ value: "true", labelKey: "chat.yes" },
	{ value: "false", labelKey: "chat.no" },
];

export default function UserInputBlock({
	fields,
	answered,
	onSubmit,
	onCancel,
}: {
	fields: UserInputField[];
	answered: boolean;
	onSubmit: (fieldValues: Record<string, string>) => void;
	onCancel: () => void;
}) {
	const { t } = useTranslation();
	const [values, setValues] = useState<Record<string, string>>(() =>
		Object.fromEntries(fields.map((f) => [f.field_name, ""])),
	);

	const handleSubmit = () => {
		const filled = Object.fromEntries(
			Object.entries(values).filter(([, v]) => v.trim()),
		);
		if (!Object.keys(filled).length) return;
		onSubmit(values);
	};

	const handleCancel = () => {
		// Single path: the page sends empty fields — agno treats that as cancel.
		onCancel();
	};

	if (answered) {
		return (
			<div className="text-xs text-muted-foreground font-mono border-l border-border pl-2 py-0.5">
				{t("chat.answerSent")}
			</div>
		);
	}

	return (
		<div className="rounded-2xl rounded-bl-sm border border-border bg-secondary px-4 py-3 flex flex-col gap-3 w-full max-w-sm shadow-md">
			{fields.map((field) => (
				<div key={field.field_name} className="flex flex-col gap-1">
					<label className="text-xs text-muted-foreground font-mono leading-snug">
						{field.field_description}
					</label>
					{field.field_type === "bool" ? (
						<div className="flex gap-2">
							{BOOL_OPTIONS.map(({ value, labelKey }) => {
								const selected = values[field.field_name] === value;
								return (
									<button
										key={value}
										onClick={() =>
											setValues((prev) => ({
												...prev,
												[field.field_name]: value,
											}))
										}
										className={cn(
											"flex-1 text-xs font-mono px-3 py-1.5 rounded-lg border transition-colors",
											selected
												? "bg-foreground text-background border-foreground"
												: "bg-background text-muted-foreground border-border hover:text-foreground hover:border-foreground",
										)}
									>
										{t(labelKey)}
									</button>
								);
							})}
						</div>
					) : (
						<textarea
							value={values[field.field_name]}
							onChange={(e) =>
								setValues((prev) => ({
									...prev,
									[field.field_name]: e.target.value,
								}))
							}
							onKeyDown={(e) => {
								if (e.key === "Enter" && !e.shiftKey) {
									e.preventDefault();
									handleSubmit();
								}
							}}
							rows={1}
							className="resize-none bg-background border border-border rounded-lg px-3 py-1.5 text-sm font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-border min-h-8.5 max-h-24 overflow-y-auto"
						/>
					)}
				</div>
			))}

			<div className="flex items-center justify-between">
				<button
					onClick={handleCancel}
					className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
				>
					<X size={12} />
					{t("common.cancel")}
				</button>

				<button
					onClick={handleSubmit}
					disabled={!fields.some((f) => values[f.field_name]?.trim())}
					className="flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-secondary-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
				>
					<ArrowUp size={12} />
					{t("chat.send")}
				</button>
			</div>
		</div>
	);
}
