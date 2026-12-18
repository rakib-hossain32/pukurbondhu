import type React from "react";

/** Minimal PukurBondhu aquatic ripple mark sized for sidebar headers. */
export function PukurBondhuLogoIcon(props: React.ComponentProps<"svg">) {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			viewBox="0 0 24 24"
			xmlns="http://www.w3.org/2000/svg"
			{...props}
		>
			<rect
				fill="currentColor"
				height="22"
				opacity="0.14"
				rx="6"
				width="22"
				x="1"
				y="1"
			/>
			<path
				d="M5 10.5C6.8 8.7 9 8.7 10.8 10.5C12.6 12.3 14.8 12.3 16.6 10.5C17.4 9.7 18.2 9.3 19 9.2"
				stroke="currentColor"
				strokeLinecap="round"
				strokeWidth="1.9"
			/>
			<path
				d="M5 15.2C6.8 13.4 9 13.4 10.8 15.2C12.6 17 14.8 17 16.6 15.2C17.4 14.4 18.2 14 19 13.9"
				stroke="currentColor"
				strokeLinecap="round"
				strokeWidth="1.9"
			/>
			<circle cx="17.5" cy="6.5" fill="#D99C2B" r="1.5" />
		</svg>
	);
}

