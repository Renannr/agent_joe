import i18n from "@/i18n";

/** Full timestamp in the current language, local time. */
export function formatDateTime(epochSeconds: number): string {
	return new Date(epochSeconds * 1000).toLocaleString(i18n.language, {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	});
}

/** "20:57" today; "21/12" on earlier days. */
export function formatWhen(epochSeconds: number): string {
	const date = new Date(epochSeconds * 1000);
	const now = new Date();
	if (date.toDateString() === now.toDateString()) {
		return date.toLocaleTimeString(i18n.language, {
			hour: "2-digit",
			minute: "2-digit",
		});
	}
	return date.toLocaleDateString(i18n.language, {
		day: "2-digit",
		month: "2-digit",
	});
}