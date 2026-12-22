/** Base da API — sobrescrevível via VITE_API_URL. */
export const API_BASE_URL = import.meta.env.VITE_API_URL ?? "";

/** Junta a base com o caminho de um endpoint. */
export function apiUrl(path: string): string {
	return `${API_BASE_URL}${path}`;
}
