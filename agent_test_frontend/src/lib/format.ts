const pad = (n: number) => String(n).padStart(2, "0");

/** "21/12/2026 20:57:03" — timestamp completo, horário local. */
export function formatDateTime(epochSeconds: number): string {
	const date = new Date(epochSeconds * 1000);
	return (
		`${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ` +
		`${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
	);
}

/** "20:57" no mesmo dia; "21/12" em dias anteriores. */
export function formatWhen(epochSeconds: number): string {
	const date = new Date(epochSeconds * 1000);
	const now = new Date();
	if (date.toDateString() === now.toDateString()) {
		return date.toLocaleTimeString("pt-BR", {
			hour: "2-digit",
			minute: "2-digit",
		});
	}
	return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
