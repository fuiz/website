import type { Attachment } from 'svelte/attachments';
import { Named } from '$lib/animation/places';
import { isStill, settle } from '$lib/animation/settle';

const GROW_MS = 500;

/**
 * Has what is in a picture of the game arrive as it does in a game, the first time it is
 * scrolled to. What is on the screen already stays as it is, and so does everything without a
 * script or for those who want no motion.
 */
export const arrive: Attachment<HTMLElement> = (scene) => {
	if (isStill() || scene.getBoundingClientRect().top < innerHeight) return;
	scene.dataset.waiting = '';

	const observer = new IntersectionObserver(
		([entry]) => {
			if (!entry.isIntersecting) return;
			observer.disconnect();
			delete scene.dataset.waiting;
			if (isStill()) return;
			settle(scene, new Named());
			for (const bar of scene.querySelectorAll('[data-stretch]')) {
				bar.animate(
					{ scale: ['1 0', '1 1'], transformOrigin: ['bottom', 'bottom'] },
					{ duration: GROW_MS, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' }
				);
			}
		},
		{ threshold: 0.35 }
	);
	observer.observe(scene);
	return () => observer.disconnect();
};
