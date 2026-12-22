import { Fragment } from "react";
import { Check, Moon, Palette, Sun } from "lucide-react";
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
	{ group: "Padrão", value: "light", label: "Light", Icon: Sun },
	{ group: "Padrão", value: "dark", label: "Dark", Icon: Moon },
	{
		group: "Gruvbox",
		value: "gruvbox-dark-soft",
		label: "Dark Soft",
		Icon: Palette,
	},
	{
		group: "Gruvbox",
		value: "gruvbox-dark-medium",
		label: "Dark Medium",
		Icon: Palette,
	},

	{
		group: "Gruvbox",
		value: "gruvbox-light-hard",
		label: "Light Hard",
		Icon: Palette,
	},
];

const GROUPS = [...new Set(THEMES.map((t) => t.group))];

/** Header do chat — mesma altura do header da sidebar (h-14). */
export default function ChatHeader({
	theme,
	onThemeChange,
}: {
	theme: ThemeName;
	onThemeChange: (theme: ThemeName) => void;
}) {
	const { Icon } = THEMES.find((t) => t.value === theme) ?? THEMES[0];

	return (
		<div className="flex justify-end items-center h-14 px-4 border-b border-border">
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
							<DropdownMenuLabel>{group}</DropdownMenuLabel>
							{THEMES.filter((t) => t.group === group).map(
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