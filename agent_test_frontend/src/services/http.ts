/** API base — overridable via VITE_API_URL. */
export const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

/** Joins the base with an endpoint path. */
export function apiUrl(path: string): string {
	return `${API_BASE_URL}${path}`;
}
