<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Palette } from '$lib/palette';
	import FancyButtonBase from './FancyButtonBase.svelte';

	let {
		palette = undefined,
		disabled = false,
		muted = false,
		interestfor = undefined,
		active = true,
		type = 'button',
		height = undefined,
		pressed = undefined,
		onclick = undefined,
		children
	}: {
		palette?: Palette;
		disabled?: boolean;
		/** Looks disabled, for a button that says why when pressed. */
		muted?: boolean;
		/** Id of the popover to show while pointed at */
		interestfor?: string;
		active?: boolean;
		type?: 'button' | 'submit' | 'reset';
		height?: string;
		/** For a button that stays chosen until pressed again. */
		pressed?: boolean;
		onclick?: () => void;
		children?: Snippet;
	} = $props();
</script>

<FancyButtonBase {type} {palette} {disabled} {muted} {interestfor} {active} {height} {pressed} {onclick}>
	<span class="content">
		{@render children?.()}
	</span>
</FancyButtonBase>

<style>
	.content {
		display: block;
		height: 100%;
		padding: 5px;
		font-weight: 500;
		box-sizing: border-box;
	}
</style>
