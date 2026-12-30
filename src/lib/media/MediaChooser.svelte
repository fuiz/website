<script lang="ts">
	import objectHash from 'object-hash';
	import { onDestroy, type Snippet, tick, untrack } from 'svelte';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import { appear } from '$lib/question-types/editor/motion';
	import type { Media } from '$lib/types';
	import { composes } from '$lib/typing';
	import { fitting } from '$lib/ui/oneLineField';
	import AddPhotoAlternateOutline from '~icons/ui/add-picture';
	import DeleteOutline from '~icons/ui/bin';
	import EditOutline from '~icons/ui/pencil';
	import { prepareImage, readImage } from './convertImage';
	import { getPictureSlot } from './pictureLoad';

	let {
		media = $bindable(),
		picture
	}: {
		media: Media | null | undefined;
		/** Shows the picture itself, for a slide whose picture is worked on in place. */
		picture?: Snippet<[remove: () => void, replace: () => void]>;
	} = $props();

	const slot = getPictureSlot();

	let gone = false;
	onDestroy(() => {
		gone = true;
		// Read by now
		if (slot.load?.error) slot.load = undefined;
	});

	// What was wrong with a file says nothing about the picture there is once it changes, as by
	// undoing.
	let last = untrack(() => media);
	$effect(() => {
		if (media === last) return;
		last = media;
		untrack(() => {
			if (slot.load?.error) slot.load = undefined;
		});
	});

	let dragOver = $state(false);
	/** Whether a picture is being made ready, which takes a moment for a large photo */
	let loading = $derived(slot.load !== undefined && slot.load.error === undefined);
	let formatError = $derived(slot.load?.error);
	let editingAlt = $state(false);
	let altDraft = $state('');
	let fileInput = $state<HTMLInputElement>();
	const replace = () => fileInput?.click();
	let altInput = $state<HTMLInputElement>();
	/** A question about a picture has another of these for it, so by id rather than in this one */
	const focusOn = (id: string) => document.getElementById(id)?.focus({ preventScroll: true });

	/** A picture can be pasted anywhere on the page, like a screenshot, also over the one there is. */
	function paste(event: ClipboardEvent) {
		if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
		const { files, types } = event.clipboardData ?? {};
		const picture = [...(files ?? [])].find(({ type }) => type.startsWith('image/'));
		// Text copied from Word or Excel brings a picture of itself along. A picture copied as a
		// file has text too, its name, but no formatting.
		if (!picture || (types?.includes('text/plain') && types.includes('text/html'))) return;
		event.preventDefault();
		loadFile(picture);
	}

	const bringsFile = (event: DragEvent) =>
		!!event.dataTransfer?.types.includes('Files') && !document.querySelector('dialog[open]');

	/**
	 * A picture can be dropped anywhere on the page, also over the one there is. Beside the
	 * frame, the browser would leave the page to show the file.
	 */
	function dragover(event: DragEvent) {
		if (!bringsFile(event)) return;
		event.preventDefault();
		dragOver = true;
	}

	function dragleave(event: DragEvent) {
		// Without one it left the window
		if (event.relatedTarget === null) dragOver = false;
	}

	function drop(event: DragEvent) {
		dragOver = false;
		if (!bringsFile(event)) return;
		event.preventDefault();
		const file = event.dataTransfer?.files.item(0);
		if (file) loadFile(file);
	}

	async function loadFile(file: Blob) {
		dragOver = false;
		const load = { key: Symbol('picture') };
		slot.load = load;
		const isLast = () => slot.load?.key === load.key;
		try {
			const result = await read(file);
			if (!isLast()) return;
			if ('error' in result) {
				slot.load = { ...load, error: result.error };
				return;
			}
			slot.load = undefined;
			// The field goes, so the keyboard goes on to what comes next
			const focused = !gone && document.activeElement?.id === 'image_input';
			if (!gone) editingAlt = false;
			slot.put(result.media);
			if (!focused) return;
			await tick();
			focusOn('image_alt');
		} catch (error) {
			console.error('Failed to read a picture', error);
			if (isLast()) slot.load = { ...load, error: m.not_an_image() };
		}
	}

	async function read(file: Blob): Promise<{ media: Media } | { error: string }> {
		const prepared = await prepareImage(file);
		if ('unsupported' in prepared) {
			return { error: m.image_format_unsupported({ format: prepared.unsupported }) };
		}
		// A photo is small by now, but a moving picture stays as it is
		if (prepared.file.size > limits.fuiz.maxImageSize) {
			return { error: m.image_too_large({ size: limits.fuiz.maxImageSize / 1e6 }) };
		}
		const data = await readImage(prepared.file);
		if (data === undefined) return { error: m.not_an_image() };
		return { media: { Image: { Base64: { data, alt: '', hash: objectHash(data) } } } };
	}

	function remove() {
		// One still being made ready isn't wanted either
		slot.load = undefined;
		media = undefined;
		editingAlt = false;
		tick().then(() => focusOn('image_input'));
	}

	function startEditAlt(currentAlt: string) {
		altDraft = currentAlt;
		editingAlt = true;
	}

	/** Done with the keyboard, which stays where it was. */
	async function leaveAlt(finish: () => void) {
		finish();
		await tick();
		focusOn('image_alt');
	}

	function commitEditAlt() {
		if (!editingAlt) return;
		if (media && 'Image' in media && 'Base64' in media.Image) {
			media.Image.Base64.alt = altDraft.trim();
		}
		editingAlt = false;
	}

	function cancelEditAlt() {
		editingAlt = false;
	}

	$effect(() => {
		if (editingAlt) altInput?.focus();
	});
</script>

<svelte:window onpaste={paste} ondragover={dragover} ondragleave={dragleave} ondrop={drop} />

<input
	bind:this={fileInput}
	class="file-input"
	tabindex={media ? -1 : undefined}
	aria-hidden={media ? true : undefined}
	type="file"
	name="image_input"
	accept="image/png, image/jpeg, image/gif, image/webp, image/avif, image/svg+xml"
	id="image_input"
	onchange={(e) => {
		const file = e.currentTarget.files?.item(0);
		// So that picking the same file again, once fixed, counts as a change
		e.currentTarget.value = '';
		if (file) loadFile(file);
	}}
/>
{#if !media}
	<label
		for="image_input"
		class={['dropzone palette-0', { 'drag-over': dragOver, loading }]}
		aria-busy={loading}
	>
		{#if loading}
			<span class="spinner"><LoadingCircle borderWidth={3} /></span>
		{:else}
			<AddPhotoAlternateOutline height="1.6em" />
		{/if}
		<span>{m.open_image()}</span>
		{#if formatError}
			<span class="format-error" role="alert">{formatError}</span>
		{/if}
	</label>
{:else if 'Image' in media && 'Base64' in media.Image}
	{const currentAlt = $derived(media.Image.Base64.alt)}
	<div
		class={['image-card', { wide: picture, 'drag-over': dragOver, loading }]}
		aria-busy={loading}
		in:appear
	>
		{#if picture}
			{@render picture(remove, replace)}
		{:else}
		<div class="image-frame">
			<button
				type="button"
				class="image-button"
				title={m.replace_image()}
				aria-label={[m.replace_image(), currentAlt].filter(Boolean).join(': ')}
				onclick={replace}
			>
				<img class="image" src={media.Image.Base64.data} alt="" />
			</button>
			{#if loading}
				<span class="spinner"><LoadingCircle borderWidth={3} /></span>
			{/if}
			<button
				type="button"
				class="remove-btn"
				aria-label={m.remove()}
				title={m.remove()}
				onclick={remove}
			>
				<DeleteOutline height="1em" />
			</button>
		</div>
		{/if}
		{#if formatError}
			<span class="format-error" role="alert">{formatError}</span>
		{/if}
		{#if editingAlt}
			<input
				bind:this={altInput}
				class="alt-input text-box"
				type="text"
				maxlength={limits.fuiz.maxImageAltLength}
				data-own-undo
				{@attach fitting(limits.fuiz.maxImageAltLength)}
				bind:value={altDraft}
				placeholder={m.image_alt()}
				aria-label={m.image_alt()}
				onblur={commitEditAlt}
				onkeydown={(e) => {
					if (composes(e)) return;
					if (e.key === 'Enter') {
						e.preventDefault();
						leaveAlt(commitEditAlt);
					} else if (e.key === 'Escape') {
						e.preventDefault();
						leaveAlt(cancelEditAlt);
					}
				}}
			/>
		{:else}
			<button
				id="image_alt"
				type="button"
				class="alt-caption"
				aria-label={currentAlt ? `${m.image_alt()}: ${currentAlt}` : undefined}
				onclick={() => startEditAlt(currentAlt)}
			>
				<EditOutline height="0.85em" />
				<span class="alt-text">
					{#if currentAlt}
						<em>{currentAlt}</em>
					{:else}
						<span class="placeholder">{m.image_alt()}</span>
					{/if}
				</span>
			</button>
		{/if}
	</div>
{/if}

<style>
	/* Hidden but still there for the keyboard, with the label drawn as its button. */
	.file-input {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		opacity: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.file-input:focus-visible + .dropzone {
		outline: 3px solid var(--secondary);
		outline-offset: 2px;
	}

	.dropzone {
		width: 100%;
		height: min(20dvh, 10em);
		margin: 0 auto;
		background: var(--surface-container-low);
		border: 1px dashed var(--outline);
		border-radius: 0.5em;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.3em;
		font-size: 0.9em;
		color: color-mix(in srgb, currentColor 65%, transparent);
		cursor: pointer;
		transition:
			background var(--quick) var(--ease-out),
			border-color var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	/* Most questions have no picture, so there it takes as little room as it can. */
	@media (max-width: 36em) {
		.dropzone {
			height: auto;
			flex-flow: row wrap;
			column-gap: 0.5em;
			padding: 0.8em;
		}
	}

	.format-error {
		margin: 0.3em 1em 0;
		font-size: 0.85em;
		text-align: center;
		color: var(--danger);
	}

	/* the message is about the previous file, and would be red on red */
	.dropzone.drag-over .format-error {
		visibility: hidden;
	}

	@media (hover: hover) {
		.dropzone:hover {
			border-color: var(--primary);
			color: var(--primary-ink);
		}
	}

	.dropzone.drag-over {
		background: var(--btn-bg);
		border-color: #fff;
		color: #fff;
	}

	.image-card {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		max-width: 100%;
		min-width: 8ch;
		margin: auto;
	}

	/* The new picture takes the place of this one. */
	.image-card.drag-over {
		border-radius: 0.5em;
		outline: 3px dashed var(--primary);
		outline-offset: 3px;
	}

	.image-card.loading .image {
		opacity: 0.4;
	}

	.spinner {
		width: 1.6em;
		height: 1.6em;
	}

	.image-frame .spinner {
		position: absolute;
		inset: 0;
		margin: auto;
	}

	.image-card.wide {
		width: 100%;
		max-width: none;
	}

	.image-frame {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		align-self: center;
		width: fit-content;
		max-width: 100%;
		min-width: 6em;
		min-height: 6em;
		background: var(--surface-container);
		border-radius: 0.5em;
		overflow: hidden;
	}

	.image-button {
		appearance: none;
		/* The picture's height goes by it */
		font: inherit;
		display: block;
		max-width: 100%;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
	}

	.image-button:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: -3px;
		border-radius: 0.5em;
	}

	.image {
		display: block;
		max-width: 100%;
		max-height: var(--image-max-height, 14em);
		width: auto;
		height: auto;
		transition: opacity var(--quick) var(--ease-out);
	}

	.remove-btn {
		position: absolute;
		top: 0.3em;
		right: 0.3em;
		appearance: none;
		font: inherit;
		background: rgba(0, 0, 0, 0.55);
		color: white;
		border: none;
		border-radius: 999px;
		width: 1.8em;
		height: 1.8em;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition: background var(--quick) var(--ease-out);
	}

	@media (hover: hover) {
		.remove-btn:hover {
			background: rgba(0, 0, 0, 0.75);
		}
	}

	.alt-caption {
		appearance: none;
		font: inherit;
		color: inherit;
		background: none;
		border: none;
		padding: 0.2em 0.3em;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		font-size: 0.8em;
		opacity: 0.75;
		cursor: pointer;
		text-align: start;
		align-self: center;
		max-width: 100%;
		transition:
			opacity var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	@media (hover: hover) {
		.alt-caption:hover {
			opacity: 1;
			color: var(--primary-ink);
		}
	}

	.alt-text em {
		font-style: italic;
	}

	.alt-text .placeholder {
		font-style: italic;
	}

	.alt-caption:focus-visible,
	.remove-btn:focus-visible {
		opacity: 1;
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
		border-radius: 0.35em;
	}

	.remove-btn:focus-visible {
		border-radius: 999px;
		outline-color: #fff;
		outline-offset: -5px;
	}

	.alt-input {
		font: inherit;
		font-size: 0.85em;
		padding: 0.3em 0.5em;
		align-self: stretch;
		text-align: center;
	}
</style>
