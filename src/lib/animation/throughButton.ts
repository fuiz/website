import { cubicOut } from 'svelte/easing';

/**
 * Something that comes out of a button and goes back into it, or just fades without one. As a
 * transition it only plays when it is switched, not when the screen around it comes up.
 */
export function throughButton(
	node: Element,
	{ button, duration = 220 }: { button?: Element | undefined; duration?: number } = {}
) {
	if (document.hidden) return { duration: 0 };
	const fade = { duration: 150, easing: cubicOut, css: (t: number) => `opacity: ${t};` };
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return fade;
	if (!button) return { ...fade, duration };
	const from = button.getBoundingClientRect();
	const to = node.getBoundingClientRect();
	const x = from.left + from.width / 2 - (to.left + to.width / 2);
	const y = from.top + from.height / 2 - (to.top + to.height / 2);
	const small = from.width / to.width;
	return {
		duration,
		easing: cubicOut,
		css: (t: number, u: number) =>
			`opacity: ${t}; transform: translate(${u * x}px, ${u * y}px) scale(${small + (1 - small) * t});`
	};
}
