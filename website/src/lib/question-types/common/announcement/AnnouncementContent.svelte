<script lang="ts">
	import type { Coming } from '$lib/client';
	import { announcementOf } from '$lib/question-types/announcements';
	import Spotlight from './Spotlight.svelte';

	// The `Unstarted`-phase splash: announces the upcoming question's type (and
	// points, when notable) with an intro animation.
	let { coming, pointsAwarded }: { coming: Coming; pointsAwarded: number } = $props();

	const { label, subtext, art } = $derived(announcementOf(coming));
</script>

<div class="announcement">
	<Spotlight {label} {subtext} {art} {pointsAwarded} />
</div>

<style>
	.announcement {
		height: 100%;
		width: 100%;
		position: relative;
		overflow: hidden;
		color: var(--on-surface);
		/* Size container the scene scales against: full-screen on host/play,
		   thumbnail-sized in the demo grid. */
		container-type: size;
		container-name: announce;
	}
</style>
