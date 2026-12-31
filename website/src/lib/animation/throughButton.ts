import { cubicOut } from 'svelte/easing';

/**
 * Something that grows from below a button at the top of the screen and shrinks back there, or
 * just fades without one. It never covers what is above it, like the question. As a transition it
 * only plays when it is switched, not when the screen around it comes up.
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
	const small = from.width / to.width;
	return {
		duration,
		easing: cubicOut,
		css: (t: number, u: number) =>
			`opacity: ${t}; transform-origin: top; transform: translateX(${u * x}px) scale(${small + (1 - small) * t});`
	};
}
