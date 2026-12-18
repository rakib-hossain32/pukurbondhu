"use client";

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";

export type TimeRangeOption<T extends string | number = string> = {
	value: T;
	label: string;
};

type TimeRangeSelectProps<T extends string | number> = {
	value: T;
	onChange: (value: T) => void;
	options: readonly TimeRangeOption<T>[];
	ariaLabel: string;
	name?: string;
	placeholder?: string;
};

export function TimeRangeSelect<T extends string | number>({
	value,
	onChange,
	options,
	ariaLabel,
	name,
	placeholder = "Range",
}: TimeRangeSelectProps<T>) {
	return (
		<Select
			name={name ?? ariaLabel.toLowerCase().replace(/\s+/g, "-")}
			onValueChange={(raw) => {
				const match = options.find((opt) => String(opt.value) === raw);
				if (match) {
					onChange(match.value);
				}
			}}
			value={String(value)}
		>
			<SelectTrigger
				aria-label={ariaLabel}
				className="w-full min-w-36 sm:w-fit"
				size="sm"
			>
				<SelectValue placeholder={placeholder} />
			</SelectTrigger>
			<SelectContent align="end">
				{options.map((option) => (
					<SelectItem key={String(option.value)} value={String(option.value)}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
