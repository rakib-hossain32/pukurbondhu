"use client";

import * as React from "react";
import {
	ArrowDownIcon,
	ArrowUpIcon,
	ChevronDownIcon,
	ChevronUpIcon,
	MinusIcon,
	TrendingDownIcon,
	TrendingUpIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type DeltaIconVariant = "default" | "trend" | "arrow" | "triangle";
type DeltaVariant = "default" | "badge";

type DeltaContextValue = {
	value: number;
	isPositiveIntent: boolean;
};

const DeltaContext = React.createContext<DeltaContextValue | null>(null);

function useDeltaContext() {
	const context = React.useContext(DeltaContext);
	if (!context) {
		throw new Error(
			"DeltaIcon and DeltaValue must be used inside a `Delta` component."
		);
	}
	return context;
}

function Delta({
	className,
	value,
	variant = "default",
	favorable,
	...props
}: React.ComponentProps<"div"> & {
	value: number;
	variant?: DeltaVariant;
	/** Override polarity when lower numeric change represents improvement (e.g. error rate). */
	favorable?: boolean;
}) {
	const isPositiveIntent = favorable ?? value > 0;

	return (
		<DeltaContext.Provider value={{ value, isPositiveIntent }}>
			{variant === "badge" ? (
				<Badge
					className={cn(
						"gap-1 border-none tabular-nums [&_svg]:size-3.5 [&_svg]:shrink-0",
						value === 0
							? "bg-muted text-muted-foreground"
							: isPositiveIntent
								? "bg-primary/10 text-primary"
								: "bg-destructive/10 text-destructive",
						className
					)}
					data-slot="delta"
					variant="secondary"
					{...(props as React.ComponentProps<typeof Badge>)}
				/>
			) : (
				<div
					className={cn(
						"inline-flex items-center gap-1 text-muted-foreground tabular-nums",
						"[&_svg]:size-3 [&_svg]:shrink-0",
						value !== 0 && (isPositiveIntent ? "text-primary" : "text-destructive"),
						className
					)}
					data-slot="delta"
					{...props}
				/>
			)}
		</DeltaContext.Provider>
	);
}

function FilledShell({
	isPositiveIntent,
	value,
	children,
}: {
	isPositiveIntent: boolean;
	value: number;
	children: React.ReactNode;
}) {
	return (
		<span
			className={cn(
				"inline-flex size-3 shrink-0 items-center justify-center rounded-full",
				"[&_svg]:size-2! [&_svg]:shrink-0 [&_svg]:stroke-3! [&_svg]:text-background",
				value === 0 && "bg-muted-foreground",
				value !== 0 && (isPositiveIntent ? "bg-primary" : "bg-destructive")
			)}
			data-slot="delta-icon"
		>
			{children}
		</span>
	);
}

function DeltaIcon({
	variant = "default",
	filled = false,
	className,
	...props
}: Omit<React.ComponentProps<"svg">, "fill"> & {
	variant?: DeltaIconVariant;
	filled?: boolean;
}) {
	const { value: resolvedValue, isPositiveIntent } = useDeltaContext();
	const mergedClassName = cn(className);

	const shell = (node: React.ReactElement) =>
		filled ? (
			<FilledShell isPositiveIntent={isPositiveIntent} value={resolvedValue}>
				{node}
			</FilledShell>
		) : (
			node
		);

	const slotProps = filled ? {} : { "data-slot": "delta-icon" as const };

	if (!resolvedValue || resolvedValue === 0) {
		return shell(
			<MinusIcon {...slotProps} className={mergedClassName} {...props} />
		);
	}

	if (variant === "triangle") {
		return shell(
			<svg
				{...slotProps}
				aria-hidden="true"
				className={mergedClassName}
				fill="currentColor"
				viewBox="0 0 10 8"
				{...props}
			>
				{resolvedValue < 0 ? (
					<path d="M0 0h10L5 8z" />
				) : (
					<path d="M5 0 10 8H0z" />
				)}
			</svg>
		);
	}

	if (resolvedValue > 0) {
		if (variant === "trend") {
			return shell(
				<TrendingUpIcon {...slotProps} className={mergedClassName} {...props} />
			);
		}
		if (variant === "arrow") {
			return shell(
				<ArrowUpIcon {...slotProps} className={mergedClassName} {...props} />
			);
		}
		return shell(
			<ChevronUpIcon {...slotProps} className={mergedClassName} {...props} />
		);
	}

	if (variant === "trend") {
		return shell(
			<TrendingDownIcon {...slotProps} className={mergedClassName} {...props} />
		);
	}
	if (variant === "arrow") {
		return shell(
			<ArrowDownIcon {...slotProps} className={mergedClassName} {...props} />
		);
	}
	return shell(
		<ChevronDownIcon {...slotProps} className={mergedClassName} {...props} />
	);
}

function DeltaValue({
	className,
	precision = 1,
	suffix = "%",
	absolute = true,
	...props
}: React.ComponentProps<"span"> & {
	precision?: number;
	suffix?: string;
	absolute?: boolean;
}) {
	const { value: resolvedValue } = useDeltaContext();
	const formattedValue = (
		absolute ? Math.abs(resolvedValue) : resolvedValue
	).toFixed(precision);

	return (
		<span
			className={cn("tabular-nums", className)}
			data-slot="delta-value"
			{...props}
		>
			{formattedValue}
			{suffix}
		</span>
	);
}

export { Delta, DeltaIcon, DeltaValue };

