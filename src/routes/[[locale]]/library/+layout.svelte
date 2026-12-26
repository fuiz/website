<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { onNavigate } from '$app/navigation';

	let { children }: { children: Snippet } = $props();

	const LISTING = '/[[locale]]/library';
	const FUIZ = '/[[locale]]/library/public/[id]';

	/** The tile last clicked, as the same fuiz can be in more than one row */
	let clicked: HTMLElement | undefined;

	function onclick(event: MouseEvent) {
		clicked = (event.target as Element | null)?.closest<HTMLElement>('[data-fuiz]') ?? undefined;
	}

	/** The tile for this fuiz: the one clicked if it is, otherwise the first on screen */
	function tileFor(id: string): HTMLElement | undefined {
		if (clicked?.isConnected && clicked.dataset.fuiz === id) return clicked;
		const tiles = [...document.querySelectorAll<HTMLElement>('[data-fuiz]')].filter(
			(tile) => tile.dataset.fuiz === id
		);
		return (
			tiles.find((tile) => {
				const { top, bottom } = tile.getBoundingClientRect();
				return bottom > 0 && top < innerHeight;
			}) ?? tiles[0]
		);
	}

	/** Gives the tile's picture and title the names the fuiz page's cover and title carry */
	function nameTile(tile: HTMLElement | undefined, on: boolean) {
		for (const [part, name] of [
			['cover', 'fuiz-cover'],
			['title', 'fuiz-title']
		]) {
			const element = tile?.querySelector<HTMLElement>(`[data-transition="${part}"]`);
			if (on) element?.style.setProperty('view-transition-name', name);
			else element?.style.removeProperty('view-transition-name');
		}
	}

	// Opening a fuiz from the library, and going back, its tile's picture and title glide
	// into the fuiz page's cover and title while the rest of the page crossfades.
	onNavigate((navigation) => {
		const from = navigation.from?.route.id;
		const to = navigation.to?.route.id;
		const opening = from === LISTING && to === FUIZ;
		const closing = from === FUIZ && to === LISTING;
		if (
			!(opening || closing) ||
			!document.startViewTransition ||
			matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			return;
		}
		const id = (opening ? navigation.to : navigation.from)?.params?.id;
		if (!id) return;

		return new Promise<void>((resolve) => {
			let tile = opening ? tileFor(id) : undefined;
			nameTile(tile, true);
			const transition = document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
				if (closing) {
					// the listing puts back what "load more" had fetched just after the
					// navigation completes, and the tile may be among those
					await tick();
					await tick();
					tile = tileFor(id);
					nameTile(tile, true);
				}
			});
			transition.finished.catch(() => {}).finally(() => nameTile(tile, false));
		});
	});
</script>

<svelte:document {onclick} />

{@render children()}

<style>
	/* The pictures keep their shape as the frame changes between the tile's and the cover's */
	:global(::view-transition-old(fuiz-cover)),
	:global(::view-transition-new(fuiz-cover)) {
		height: 100%;
		object-fit: cover;
	}

	:global(::view-transition-group(fuiz-cover)) {
		overflow: clip;
		border-radius: 0.8em;
	}

	:global(::view-transition-group(fuiz-cover)),
	:global(::view-transition-group(fuiz-title)) {
		animation-duration: 300ms;
		animation-timing-function: cubic-bezier(0.2, 0, 0, 1);
	}
</style>
