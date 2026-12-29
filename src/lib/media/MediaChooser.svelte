<script lang="ts">
	import objectHash from 'object-hash';
	import type { Snippet } from 'svelte';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import type { Media } from '$lib/types';
	import AddPhotoAlternateOutline from '~icons/material-symbols/add-photo-alternate-outline';
	import DeleteOutline from '~icons/material-symbols/delete-outline';
	import EditOutline from '~icons/material-symbols/edit-outline';
	import { prepareImage, readImage } from './convertImage';

	let {
		media = $bindable(),
		picture
	}: {
		media: Media | null | undefined;
		/** Shows the picture itself, for a slide whose picture is worked on in place. */
		picture?: Snippet<[remove: () => void]>;
	} = $props();

	let dragOver = $state(false);
	let formatError = $state<string>();
	let editingAlt = $state(false);
	let altDraft = $state('');
	let altInput = $state<HTMLInputElement>();
	/** Counts calls to `loadFile`, so a slow conversion can't replace a later file. */
	let loads = 0;

	/** A picture pasted anywhere on the page, like a screenshot, lands in the empty frame. */
	function paste(event: ClipboardEvent) {
		if (media || event.defaultPrevented || document.querySelector('dialog[open]')) return;
		const { files, types } = event.clipboardData ?? {};
		const picture = [...(files ?? [])].find(({ type }) => type.startsWith('image/'));
		// text copied from Word or Excel brings a picture of itself along
		if (!picture || types?.includes('text/plain')) return;
		event.preventDefault();
		loadFile(picture);
	}

	async function loadFile(file: Blob | undefined) {
		const load = ++loads;
		dragOver = false;
		formatError = undefined;
		if (file === undefined) {
			media = undefined;
			return;
		}

		const prepared = await prepareImage(file);
		if (load !== loads) return;
		if ('unsupported' in prepared) {
			formatError = m.image_format_unsupported({ format: prepared.unsupported });
			return;
		}

		const data = await readImage(prepared.file);
		if (load !== loads) return;
		if (data === undefined) {
			formatError = m.not_an_image();
			return;
		}
		media = { Image: { Base64: { data, alt: '', hash: objectHash(data) } } };
	}

	function remove() {
		media = undefined;
		editingAlt = false;
	}

	function startEditAlt(currentAlt: string) {
		altDraft = currentAlt;
		editingAlt = true;
	}

	function commitEditAlt() {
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

<svelte:window onpaste={paste} />

{#if !media}
	<input
		class="file-input"
		type="file"
		name="image_input"
		accept="image/png, image/jpeg, image/gif, image/webp, image/avif"
		id="image_input"
		onchange={(e) => loadFile(e.currentTarget.files?.item(0) ?? undefined)}
	/>
	<label
		for="image_input"
		class="dropzone palette-0"
		class:drag-over={dragOver}
		ondragover={(e) => {
			e.preventDefault();
			dragOver = true;
		}}
		ondragenter={() => {
			dragOver = true;
		}}
		ondragleave={() => {
			dragOver = false;
		}}
		ondrop={(e) => {
			e.preventDefault();
			dragOver = false;
			const files = e.dataTransfer?.files ?? undefined;
			if (files && files.length > 0) {
				loadFile(e.dataTransfer?.files?.item(0) ?? undefined);
			}
		}}
	>
		<AddPhotoAlternateOutline height="1.6em" />
		<span>{m.open_image()}</span>
		{#if formatError}
			<span class="format-error" role="alert">{formatError}</span>
		{/if}
	</label>
{:else if 'Image' in media}
	{#if 'Base64' in media.Image}
		{@const currentAlt = media.Image.Base64.alt}
		<div class="image-card" class:wide={picture}>
			{#if picture}
				{@render picture(remove)}
			{:else}
			<div class="image-frame">
				<img class="image" src={media.Image.Base64.data} alt={currentAlt} />
				<button
					type="button"
					class="remove-btn"
					aria-label={m.remove()}
					onclick={remove}
				>
					<DeleteOutline height="1em" />
				</button>
			</div>
			{/if}
			{#if editingAlt}
				<input
					bind:this={altInput}
					class="alt-input"
					type="text"
					maxlength={limits.fuiz.maxImageAltLength}
					bind:value={altDraft}
					placeholder={m.image_alt()}
					onblur={commitEditAlt}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							commitEditAlt();
						} else if (e.key === 'Escape') {
							e.preventDefault();
							cancelEditAlt();
						}
					}}
				/>
			{:else}
				<button type="button" class="alt-caption" onclick={() => startEditAlt(currentAlt)}>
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
		aspect-ratio: 16 / 9;
		width: 100%;
		max-width: 40ch;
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
			background 200ms,
			border-color 200ms,
			color 200ms;
	}

	/* Most questions have no picture, so there it takes as little room as it can. */
	@media (max-width: 36em) {
		.dropzone {
			aspect-ratio: auto;
			flex-flow: row wrap;
			column-gap: 0.5em;
			max-width: none;
			padding: 0.8em;
		}
	}

	/* On a laptop, room for the answers below */
	@media (min-width: 36em) and (max-height: 850px) {
		.dropzone {
			max-height: 22dvh;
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

	.dropzone:hover {
		border-color: var(--primary);
		color: var(--primary-ink);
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
		max-width: max(40ch, 100%);
		min-width: 8ch;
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

	.image {
		display: block;
		max-width: 100%;
		max-height: var(--image-max-height, 14em);
		width: auto;
		height: auto;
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
		transition: background 100ms ease-out;
	}

	.remove-btn:hover {
		background: rgba(0, 0, 0, 0.75);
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
		opacity: 0.7;
		cursor: pointer;
		text-align: start;
		align-self: center;
		max-width: 100%;
		transition:
			opacity 100ms ease-out,
			color 100ms ease-out;
	}

	.alt-caption:hover {
		opacity: 1;
		color: var(--primary-ink);
	}

	.alt-text em {
		font-style: italic;
	}

	.alt-text .placeholder {
		font-style: italic;
		opacity: 0.7;
	}

	.alt-input {
		appearance: none;
		font: inherit;
		font-size: 0.85em;
		font-style: italic;
		color: inherit;
		background: var(--surface-container-low);
		border: 1px solid var(--primary);
		border-radius: 0.35em;
		padding: 0.3em 0.5em;
		outline: none;
		align-self: stretch;
		text-align: center;
		box-sizing: border-box;
	}
</style>
