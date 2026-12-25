import { create } from "zustand";

export type ThemeName =
	| "light"
	| "dark"
	| "gruvbox-dark-soft"
	| "gruvbox-dark-medium"
	| "gruvbox-light-hard";

/**
 * Classes applied to <html> per theme. Dark gruvbox variants also get the
 * "dark" class so shadcn `dark:` utilities keep working.
 */
const THEME_CLASSES: Record<ThemeName, string[]> = {
	light: [],
	dark: ["dark"],
	"gruvbox-dark-soft": ["dark", "gruvbox-dark-soft"],
	"gruvbox-dark-medium": ["dark", "gruvbox-dark-medium"],
	"gruvbox-light-hard": ["gruvbox-light-hard"],
};

const ALL_THEME_CLASSES: string[] = Object.values(THEME_CLASSES).flat();

function applyTheme(theme: ThemeName) {
	const root = document.documentElement;
	root.classList.remove(...ALL_THEME_CLASSES);
	for (const cls of THEME_CLASSES[theme]) root.classList.add(cls);
}

function initialTheme(): ThemeName {
	const root = document.documentElement;
	const gruvbox = (Object.keys(THEME_CLASSES) as ThemeName[]).find(
		(t) => t.startsWith("gruvbox") && root.classList.contains(t),
	);
	if (gruvbox) return gruvbox;
	return root.classList.contains("dark") ? "dark" : "light";
}

interface ThemeState {
	theme: ThemeName;
	setTheme: (theme: ThemeName) => void;
}

export const useThemeStore = create<ThemeState>()((set) => ({
	theme: initialTheme(),
	setTheme: (theme) => {
		applyTheme(theme);
		set({ theme });
	},
}));