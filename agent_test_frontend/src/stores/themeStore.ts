import { create } from "zustand";

interface ThemeState {
	dark: boolean;
	toggle: () => void;
}

export const useThemeStore = create<ThemeState>()((set, get) => ({
	dark: document.documentElement.classList.contains("dark"),
	toggle: () => {
		const isDark = !get().dark;
		document.documentElement.classList.toggle("dark", isDark);
		set({ dark: isDark });
	},
}));
