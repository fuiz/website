<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Palette } from '$lib/palette';
	import FancyAnchorButtonBase from './FancyAnchorButtonBase.svelte';

	let {
		palette = undefined,
		href,
		download,
		onclick,
		children
	}: {
		palette?: Palette;
		href: string;
		download?: unknown;
		onclick?: (event: MouseEvent) => void;
		children?: Snippet;
	} = $props();
</script>

<FancyAnchorButtonBase {palette} {href} {download} {onclick}>
	<span class="content">
		{@render children?.()}
	</span>
</FancyAnchorButtonBase>

<style>
	.content {
		display: block;
		height: 100%;
		padding: 5px;
		font-weight: bold;
		box-sizing: border-box;
	}
</style>
