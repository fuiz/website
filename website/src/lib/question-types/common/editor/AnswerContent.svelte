<script lang="ts">
	import { answerText, withText } from '$lib/answers';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import { limits } from '$lib/limits';
	import { getFindPicture } from '$lib/media/findPicture';
	import { getImageInfo } from '$lib/media/imageInfo';
	import { PICTURE_TYPES, pastedPicture, readPicture } from '$lib/media/readPicture';
	import * as m from '$lib/paraglide/messages.js';
	import type { TextOrMedia } from '$lib/types';
	import IconButton from '$lib/ui/IconButton.svelte';
	import OverflowMenu from '$lib/ui/OverflowMenu.svelte';
	import Textbox from '$lib/ui/Textbox.svelte';
	import AddPicture from '~icons/ui/add-picture';
	import Close from '~icons/ui/close';
	import Search from '~icons/ui/search';

	/**
	 * What an answer says, in words or with a picture. The words written for one that gets a
	 * picture become what describes it, and they are the answer again if the picture goes.
	 */
	let {
		content = $bindable(),
		index,
		maxBytes = undefined,
		canHavePicture = true
	}: {
		content: TextOrMedia;
		index: number;
		maxBytes?: number | undefined;
		canHavePicture?: boolean;
	} = $props();

	let text = $derived(answerText(content));
	let picture = $derived(content.Media && getImageInfo(content.Media));

	const findPicture = getFindPicture();
	const id = $props.id();
	let element = $state<HTMLElement>();

	let fileInput = $state<HTMLInputElement>();
	let loading = $state(false);
	let dragOver = $state(false);
	let error = $state<string>();

	async function load(file: Blob | Promise<Blob>, alt = '') {
		error = undefined;
		loading = true;
		const read = await readPicture(file, text || alt);
		loading = false;
		if ('error' in read) error = read.error;
		// With what was written meanwhile
		else content = withText({ Media: read.media }, answerText(content) || alt);
	}

	function paste(event: ClipboardEvent) {
		const file = canHavePicture ? pastedPicture(event) : undefined;
		if (!file) return;
		event.preventDefault();
		event.stopPropagation();
		load(file);
	}

	const bringsFile = (event: DragEvent) =>
		canHavePicture && !!event.dataTransfer?.types.includes('Files');

	function dragover(event: DragEvent) {
		if (!bringsFile(event)) return;
		event.preventDefault();
		event.stopPropagation();
		dragOver = true;
	}

	function drop(event: DragEvent) {
		dragOver = false;
		if (!bringsFile(event)) return;
		event.preventDefault();
		const file = event.dataTransfer?.files.item(0);
		if (file) load(file);
	}
</script>

<!-- Only listens to the field inside, and to a picture brought over it -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
	bind:this={element}
	class={['content', { pictured: picture, 'drag-over': dragOver }]}
	onpastecapture={paste}
	ondragover={dragover}
	ondragleave={() => (dragOver = false)}
	ondrop={drop}
>
	{#if canHavePicture}
		<input
			bind:this={fileInput}
			type="file"
			hidden
			accept={PICTURE_TYPES}
			onchange={({ currentTarget }) => {
				const file = currentTarget.files?.item(0);
				// So that picking the same file again counts as a change
				currentTarget.value = '';
				if (file) load(file);
			}}
		/>
	{/if}
	{#if picture}
		<span class="frame">
			<button
				type="button"
				class="picture"
				title={m.replace_image()}
				aria-label={[m.replace_image(), text].filter(Boolean).join(': ')}
				onclick={() => fileInput?.click()}
			>
				<img src={picture.src} alt="" />
			</button>
			<button
				type="button"
				class="remove"
				title={m.remove_image()}
				aria-label={`${m.remove_image()}: ${text || index + 1}`}
				onclick={() => (content = { Text: text })}
			>
				<Close height="0.9em" width="0.9em" />
			</button>
		</span>
	{/if}
	<span class="words">
		<Textbox
			bind:value={() => text, (words) => (content = withText(content, words))}
			placeholder={picture ? m.image_alt() : m.answer_text()}
			label={`${picture ? m.image_alt() : m.answer_text()} ${index + 1}`}
			centered={false}
			lightText
			rich={picture ? undefined : 'line'}
			maxLength={picture ? limits.fuiz.maxImageAltLength : limits.fuiz.maxAnswerTextLength}
			{maxBytes}
		/>
		{#if error}<span class="error" role="alert">{error}</span>{/if}
	</span>
	{#if loading}
		<span class="loading"><LoadingCircle borderWidth={2} /></span>
	{:else if canHavePicture && !picture}
		<span class={['add', { empty: !text }]}>
			{const find = $derived(findPicture())}
			{#snippet add(popovertarget?: string)}
				<IconButton
					alt={m.open_image()}
					label={`${m.open_image()}: ${text || index + 1}`}
					{popovertarget}
					onclick={popovertarget ? undefined : () => fileInput?.click()}
				>
					<AddPicture height="1.25em" />
				</IconButton>
			{/snippet}
			{#if find}
				<OverflowMenu
					id="{id}-picture"
					label={m.open_image()}
					items={[
						{ label: m.open_image(), icon: AddPicture, onclick: () => fileInput?.click() },
						{
							label: m.find_image(),
							icon: Search,
							onclick: () => element && find({ beside: element, words: text, onpick: load })
						}
					]}
				>
					{#snippet trigger()}{@render add(`${id}-picture`)}{/snippet}
				</OverflowMenu>
			{:else}
				{@render add()}
			{/if}
		</span>
	{/if}
</span>

<style>
	.content {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.3em;
		border-radius: 0.4em;
	}

	.drag-over {
		outline: 2px dashed currentColor;
		outline-offset: 1px;
	}

	.words {
		flex: 1;
		min-width: 0;
	}

	.frame {
		position: relative;
		flex: none;
		display: flex;
		margin-block: 0.25em;
	}

	/* On the same ground as in the game */
	.picture {
		appearance: none;
		display: flex;
		padding: 0;
		border: 0;
		border-radius: 0.4em;
		overflow: hidden;
		background: #ebe9f0;
		font: inherit;
		cursor: pointer;
	}

	.picture:focus-visible,
	.remove:focus-visible {
		outline: 3px solid currentColor;
		outline-offset: 2px;
	}

	img {
		display: block;
		min-width: 2em;
		max-width: 7em;
		height: 4em;
		object-fit: contain;
	}

	.remove {
		position: absolute;
		top: 0.2em;
		inset-inline-end: 0.2em;
		appearance: none;
		display: flex;
		padding: 0.25em;
		border: 0;
		border-radius: 50%;
		background: rgb(0 0 0 / 0.6);
		color: #fff;
		font: inherit;
		cursor: pointer;
	}

	.remove:hover {
		background: rgb(0 0 0 / 0.8);
	}

	/* More of it to hit with a finger than its drawing */
	.remove::after {
		content: '';
		position: absolute;
		inset: -0.4em;
	}

	.loading {
		width: 1.25em;
		height: 1.25em;
		margin-inline: 0.25em;
	}

	.error {
		display: block;
		padding: 0.1em 0.3em 0.3em;
		font-size: 0.85em;
	}

	.add {
		display: flex;
	}

	/* An answer in words hardly ever needs it, so it is only in sight while it can be reached */
	@media (hover: hover) {
		.add:not(.empty) {
			opacity: 0;
		}

		.content:is(:hover, :focus-within) .add {
			opacity: 1;
		}
	}
</style>
