<script lang="ts">
	import { untrack } from 'svelte';
	import { limits } from '$lib/limits';
	import { prepareImage, readImage } from '$lib/media/convertImage';
	import { fitTransparent } from '$lib/media/fitTransparent';
	import * as m from '$lib/paraglide/messages.js';
	import type { Base64Media } from '$lib/types';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import AddPhotoAlternateOutline from '~icons/material-symbols/add-photo-alternate-outline';

	/**
	 * Picks the picture shown for the fuiz in the library: one of its slide images, or one
	 * uploaded only for this, or none (picking the selected picture again). Players never see
	 * the cover during a game.
	 */
	let {
		images,
		alt,
		cover = $bindable()
	}: {
		/** The slide images, without repeats, first slide first */
		images: Base64Media[];
		/** Alt text for an uploaded cover */
		alt: string;
		/** null or undefined for no picture */
		cover: Base64Media | null | undefined;
	} = $props();

	let formatError = $state<string>();

	const same = (a: Base64Media | null | undefined, b: Base64Media) =>
		a?.Image.Base64.data === b.Image.Base64.data;

	/** One that isn't in the quiz was uploaded before, and the form came back with it */
	let uploaded = $state.raw<Base64Media | undefined>(
		untrack(() => (cover && !images.some((image) => same(cover, image)) ? cover : undefined))
	);

	let choices = $derived(uploaded ? [uploaded, ...images] : images);

	async function upload(file: File | undefined) {
		formatError = undefined;
		if (!file) return;
		const prepared = await prepareImage(file);
		if ('unsupported' in prepared) {
			formatError = m.image_format_unsupported({ format: prepared.unsupported });
			return;
		}
		const data = await readImage(prepared.file);
		if (data === undefined) {
			formatError = m.not_an_image();
			return;
		}
		// a quiz title can be longer than an image description may be
		uploaded = {
			Image: { Base64: { data, alt: alt.slice(0, limits.fuiz.maxImageAltLength) } }
		};
		cover = uploaded;
	}
</script>

<div class="group">
	<SectionLabel as="span">{m.cover_image()}</SectionLabel>
	<div class="choices" role="radiogroup" aria-label={m.cover_image()}>
		{#each choices as image, i (i + image.Image.Base64.data.slice(-32))}
			<button
				type="button"
				class="choice"
				role="radio"
				aria-checked={same(cover, image)}
				class:selected={same(cover, image)}
				onclick={() => (cover = same(cover, image) ? null : image)}
			>
				<img src={image.Image.Base64.data} alt={image.Image.Base64.alt} use:fitTransparent />
			</button>
		{/each}
		<label class="choice upload" title={m.upload_image()}>
			<input
				type="file"
				accept="image/png, image/jpeg, image/gif, image/webp, image/avif"
				aria-label={m.upload_image()}
				onchange={(e) => {
					upload(e.currentTarget.files?.[0]);
					// so the same file can be picked again after a problem with it
					e.currentTarget.value = '';
				}}
			/>
			<AddPhotoAlternateOutline height="1.4em" width="1.4em" />
		</label>
	</div>
	{#if formatError}
		<span class="error" role="alert">{formatError}</span>
	{/if}
</div>

<style>
	.group {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	.choices {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.5em;
	}

	.choice {
		appearance: none;
		aspect-ratio: 3 / 2;
		padding: 0;
		border: none;
		border-radius: 0.5em;
		overflow: hidden;
		background: var(--surface-container-high);
		color: inherit;
		font: inherit;
		cursor: pointer;
		outline: none;
		transition: box-shadow var(--quick) var(--ease-out);
	}

	.choice img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* An inset ring keeps the tiles flush with the column edges */
	.choice.selected {
		box-shadow: inset 0 0 0 2px var(--on-surface);
	}

	.choice:focus-visible,
	.upload:focus-within {
		box-shadow: inset 0 0 0 2px var(--primary);
	}

	.upload {
		position: relative;
		display: grid;
		place-items: center;
		box-sizing: border-box;
		border: 1px dashed var(--outline);
		background: none;
		opacity: 0.75;
	}

	.upload:hover {
		opacity: 1;
		border-color: var(--on-surface);
	}

	.upload input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}

	.error {
		font-size: 0.85em;
		color: var(--danger);
		padding-inline: 0.3em;
	}
</style>
