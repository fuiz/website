<script lang="ts">
	import { tick } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { composes } from '$lib/typing';
	import ChevronLeft from '~icons/ui/chevron-left';
	import ChevronRight from '~icons/ui/chevron-right';
	import Search from '~icons/ui/search';
	import { fetchPicture, type PictureRequest } from './findPicture';
	import { pictureRows } from './pictureRows';
	import type { FoundPicture, FoundPictures } from './pictureSearch';

	/** Free pictures from the web, to pick one for a question or an answer. */

	let {
		suggest
	}: {
		/** What might be looked for, going by the question */
		suggest: () => string[];
	} = $props();

	const id = $props.id();
	const anchor = `--${id}-pictures`;

	let panel = $state<HTMLElement>();
	let input = $state<HTMLInputElement>();
	let request = $state.raw<PictureRequest>();
	let words = $state('');
	let suggestions = $state.raw<string[]>([]);

	/** What is shown, and what it was found by */
	let found = $state.raw<FoundPictures & { words: string; page: number }>();
	let loading = $state(false);
	let failed = $state(false);
	/** Some are no longer where they were */
	let gone = $state.raw<FoundPicture[]>([]);
	let last: AbortController | undefined;

	export async function open(next: PictureRequest) {
		request?.beside.style.removeProperty('anchor-name');
		request = next;
		suggestions = suggest();
		next.beside.style.setProperty('anchor-name', anchor);
		// Without words of its own it goes on with what was found last
		if (next.words && next.words !== found?.words) {
			words = next.words;
			search(1);
		}
		await tick();
		panel?.showPopover();
		input?.focus();
		input?.select();
	}

	function close() {
		last?.abort();
		loading = false;
	}

	async function search(page: number) {
		const wanted = page === 1 ? words.trim() : (found?.words ?? '');
		if (!wanted) return;
		last?.abort();
		const current = new AbortController();
		last = current;
		loading = true;
		failed = false;
		try {
			const query = new URLSearchParams({ q: wanted, page: String(page) });
			const response = await fetch(`/api/pictures?${query}`, { signal: current.signal });
			if (!response.ok) throw new Error(`Failed to search: ${response.status}`);
			const result: FoundPictures = await response.json();
			if (last !== current) return;
			gone = [];
			found = { ...result, words: wanted, page };
		} catch (error) {
			if (last !== current || current.signal.aborted) return;
			console.error('Failed to search for pictures', error);
			failed = true;
			found = undefined;
		}
		loading = false;
	}

	function pick(picture: FoundPicture) {
		request?.onpick(fetchPicture(picture), found?.words ?? '');
		panel?.hidePopover();
	}

	/** The room for the pictures, its width over its height */
	let width = $state(2);
	let height = $state(1);
	let box = $derived(height ? width / height : 2);
	/** Stands in for pictures that are on their way */
	const COMING = [1.5, 1.3, 0.8, 1.5, 1.5, 0.7, 1.8, 1.3, 1.3, 1.5, 1.5, 0.9];

	let shown = $derived(found?.pictures.filter((picture) => !gone.includes(picture)) ?? []);
	/** Very long and very tall ones lose a little, or they would leave the others no room */
	const within = (shape: number) => Math.min(2.6, Math.max(0.6, shape));
	const percent = (part: number) => `${part * 100}%`;
</script>

<div
	bind:this={panel}
	popover="auto"
	role="dialog"
	aria-label={m.find_image()}
	class={['floating panel', { over: request?.over }]}
	style:position-anchor={anchor}
	ontoggle={(event) => {
		if (event.newState === 'closed') close();
	}}
>
	{#if request}
		<form
			class="search text-box"
			role="search"
			onsubmit={(event) => {
				event.preventDefault();
				search(1);
			}}
		>
			<input
				bind:this={input}
				type="search"
				enterkeyhint="search"
				placeholder={m.find_image()}
				aria-label={m.find_image()}
				autocomplete="off"
				maxlength="100"
				bind:value={words}
				onkeydown={(event) => {
					if (event.key === 'Enter' && composes(event)) event.preventDefault();
				}}
			/>
			<button type="submit" aria-label={m.search()} title={m.search()}>
				<Search height="1.15em" width="1.15em" />
			</button>
		</form>
		{#if suggestions.length}
			<div class="suggestions">
				{#each suggestions as suggestion (suggestion)}
					<button
						type="button"
						aria-pressed={found?.words === suggestion}
						onclick={() => {
							words = suggestion;
							search(1);
						}}
					>
						<bdi>{suggestion}</bdi>
					</button>
				{/each}
			</div>
		{/if}
		{#if loading || failed || found}
			<div class="results" aria-busy={loading} bind:clientWidth={width} bind:clientHeight={height}>
				{#if loading}
					{#each pictureRows(COMING, box) as row (row.from)}
						<div class="row" style:height={percent(row.height)}>
							{#each COMING.slice(row.from, row.to) as shape, i (i)}
								<span class="coming" style:flex-grow={shape}></span>
							{/each}
						</div>
					{/each}
				{:else if shown.length > 0}
					{const shapes = $derived(shown.map(({ shape }) => within(shape)))}
					{#each pictureRows(shapes, box) as row (row.from)}
						<div class="row" style:height={percent(row.height)} style:width={percent(row.width)}>
							{#each shown.slice(row.from, row.to) as picture (picture.small)}
								<button
									type="button"
									class="found"
									style:flex-grow={within(picture.shape)}
									aria-label={picture.title || m.find_image()}
									onclick={() => pick(picture)}
								>
									<img
										src={picture.small}
										referrerpolicy="origin"
										alt=""
										onerror={() => (gone = [...gone, picture])}
									/>
									{#if picture.title}<span class="title"><bdi>{picture.title}</bdi></span>{/if}
								</button>
							{/each}
						</div>
					{/each}
				{:else}
					<p role="status">{failed ? m.something_went_wrong() : m.no_images_found()}</p>
				{/if}
			</div>
			<div class="foot">
				<!-- i18n-ignore -->
				<a href="https://openverse.org" target="_blank" rel="noopener noreferrer">Openverse</a>
				<div class="turns">
					<button
						type="button"
						title={m.previous()}
						aria-label={m.previous()}
						disabled={loading || !found || found.page === 1}
						onclick={() => found && search(found.page - 1)}
					>
						<ChevronLeft class="turn" height="1.4em" width="1.4em" />
					</button>
					<button
						type="button"
						title={m.next()}
						aria-label={m.next()}
						disabled={loading || !found?.more}
						onclick={() => found && search(found.page + 1)}
					>
						<ChevronRight class="turn" height="1.4em" width="1.4em" />
					</button>
				</div>
			</div>
		{/if}
	{/if}
</div>

<style>
	.panel {
		position: fixed;
		position-area: bottom;
		position-try-fallbacks: flip-block, bottom span-all, top span-all, --low;
		inset: auto;
		width: min(36em, 100vw - 1em);
		margin: 0.3em 0 0.5em;
		padding: 0.6em;
		flex-direction: column;
		gap: 0.6em;
	}

	/* In place of the buttons that opened it, or as low as the window allows */
	.over {
		position-area: none;
		top: anchor(top);
		width: max(anchor-size(width), 20em);
		justify-self: anchor-center;
		position-try-fallbacks: --low;
		margin-block: 0;
	}

	@position-try --low {
		position-area: none;
		justify-self: anchor-center;
		top: auto;
		bottom: 0.6em;
	}

	/* Above the keyboard of a phone */
	@media (max-width: 30em) {
		.panel {
			position-area: none;
			position-try-fallbacks: none;
			inset: 0.5em auto auto 0.5em;
			width: calc(100% - 1em);
			margin: 0;
			justify-self: auto;
		}
	}

	.panel:popover-open {
		display: flex;
	}

	.search {
		display: flex;
		align-items: center;
	}

	.search:focus-within {
		border-color: var(--on-surface);
	}

	input {
		appearance: none;
		flex: 1;
		min-width: 0;
		padding: 0.4em 0 0.4em 0.7em;
		border: none;
		outline: none;
		background: none;
		font: inherit;
		color: inherit;
	}

	/* The words are selected when it opens, so typing clears them */
	input::-webkit-search-cancel-button {
		display: none;
	}

	button {
		appearance: none;
		border: 0;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	button:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.search button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2em;
		height: 2em;
		margin: 0.2em;
		padding: 0;
		border-radius: 0.45em;
		background: var(--on-surface);
		color: var(--surface);
	}

	.suggestions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35em;
	}

	.suggestions button {
		max-width: 100%;
		padding: 0.25em 0.75em;
		border-radius: 1em;
		background: var(--hover);
		font-size: 0.9em;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.suggestions button[aria-pressed='true'] {
		background: var(--selected);
	}

	/* As tall with nothing in it, so that the panel stays where it is */
	.results {
		--gap: 0.3em;
		display: flex;
		flex-direction: column;
		aspect-ratio: 2;
		margin: calc(var(--gap) / -2);
	}

	@media (max-width: 30em) {
		.results {
			aspect-ratio: 1;
		}
	}

	.row {
		display: flex;
		flex: none;
	}

	.found,
	.coming {
		flex: 1 1 0;
		min-width: 0;
		margin: calc(var(--gap) / 2);
		border-radius: 0.45em;
	}

	.coming {
		background: var(--hover);
		animation: coming 1.2s ease-in-out infinite alternate;
	}

	@keyframes coming {
		to {
			opacity: 0.4;
		}
	}

	.found {
		position: relative;
		padding: 0;
		overflow: hidden;
		/* As in the game */
		background: #ebe9f0;
	}

	/* Or a white one would have no edge */
	.found::after {
		content: '';
		position: absolute;
		inset: 0;
		border: 1px solid rgb(0 0 0 / 0.15);
		border-radius: inherit;
	}

	.found:hover {
		outline: 3px solid var(--on-surface);
	}

	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.title {
		position: absolute;
		inset: auto 0 0;
		padding: 0.25em 0.5em;
		overflow: hidden;
		background: rgb(0 0 0 / 0.7);
		color: #fff;
		font-size: 0.7em;
		text-align: start;
		text-overflow: ellipsis;
		white-space: nowrap;
		opacity: 0;
		transition: opacity var(--quick) var(--ease-out);
	}

	.found:is(:hover, :focus-visible) .title {
		opacity: 1;
	}

	p {
		margin: auto;
	}

	.foot,
	.turns {
		display: flex;
		align-items: center;
		gap: 0.35em;
	}

	.foot {
		justify-content: space-between;
	}

	a {
		font-size: 0.8em;
		color: var(--on-surface-variant);
	}

	.turns button {
		display: flex;
		padding: 0.25em;
		border-radius: 0.45em;
		background: var(--hover);
	}

	.turns button:hover:enabled {
		background: var(--selected);
	}

	.turns button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.foot :global(.turn:dir(rtl)) {
		transform: scaleX(-1);
	}
</style>
