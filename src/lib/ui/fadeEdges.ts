/**
 * Fades a scrolling list out at an edge that has more past it, and leaves it
 * crisp at an edge that doesn't. Does nothing while the list can't scroll. Use with `{@attach fadeEdges}`.
 */
export function fadeEdges(node: HTMLElement) {
	const update = () => {
		const scrolls = getComputedStyle(node).overflowY === 'auto';
		const above = scrolls && node.scrollTop > 1;
		const below = scrolls && node.scrollTop + node.clientHeight < node.scrollHeight - 1;
		const stops = [
			above ? 'transparent, #000 2.4em' : '#000',
			below ? '#000 calc(100% - 2.4em), transparent' : '#000'
		];
		node.style.maskImage = above || below ? `linear-gradient(${stops.join(', ')})` : '';
	};

	const resized = new ResizeObserver(update);
	const changed = new MutationObserver(update);
	resized.observe(node);
	changed.observe(node, { childList: true, subtree: true, attributeFilter: ['class'] });
	node.addEventListener('scroll', update, { passive: true });
	update();

	return () => {
		resized.disconnect();
		changed.disconnect();
		node.removeEventListener('scroll', update);
	};
}
