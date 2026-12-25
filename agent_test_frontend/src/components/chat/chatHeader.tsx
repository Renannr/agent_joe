import { Fragment } from "react";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ThemeName } from "@/stores/themeStore";

const THEMES: {
	group: string;
	value: ThemeName;
	label: string;
	Icon: typeof Sun;
}[] = [
	{ group: "default", value: "light", label: "Light", Icon: Sun },
	{ group: "default", value: "dark", label: "Dark", Icon: Moon },
	{
		group: "gruvbox",
		value: "gruvbox-dark-soft",
		label: "Dark Soft",
		Icon: Palette,
	},
	{
		group: "gruvbox",
		value: "gruvbox-dark-medium",
		label: "Dark Medium",
		Icon: Palette,
	},
	{
		group: "gruvbox",
		value: "gruvbox-light-hard",
		label: "Light Hard",
		Icon: Palette,
	},
];

const GROUPS = [...new Set(THEMES.map((t) => t.group))];

/** Chat header — h-14 to match the sidebar header. */
export default function ChatHeader({
	theme,
	onThemeChange,
}: {
	theme: ThemeName;
	onThemeChange: (theme: ThemeName) => void;
}) {
	const { t, i18n } = useTranslation();
	const { Icon } = THEMES.find((item) => item.value === theme) ?? THEMES[0];
	const isPt = i18n.language === "pt-BR";

	return (
		<div className="flex justify-end items-center gap-1 h-14 px-4 border-b border-border">
			<Button
				size="sm"
				variant="ghost"
				onClick={() => i18n.changeLanguage(isPt ? "en" : "pt-BR")}
				aria-label={t("header.language")}
				className="text-xs font-medium px-2 text-muted-foreground hover:text-foreground hover:bg-muted"
			>
				{isPt ? "PT-BR" : "EN"}
			</Button>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						size="icon"
						variant="ghost"
						className="text-muted-foreground hover:text-foreground hover:bg-muted"
					>
						<Icon size={16} />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="min-w-40">
					{GROUPS.map((group, gi) => (
						<Fragment key={group}>
							{gi > 0 && <DropdownMenuSeparator />}
							<DropdownMenuLabel>{t(`header.group.${group}`)}</DropdownMenuLabel>
							{THEMES.filter((item) => item.group === group).map(
								({ value, label, Icon: ItemIcon }) => (
									<DropdownMenuItem
										key={value}
										onClick={() => onThemeChange(value)}
									>
										<ItemIcon size={16} />
										{label}
										{theme === value && (
											<Check
												size={14}
												className="ml-auto text-muted-foreground"
											/>
										)}
									</DropdownMenuItem>
								),
							)}
						</Fragment>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}