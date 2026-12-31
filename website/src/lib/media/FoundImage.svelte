<script lang="ts">
	/**
	 * One of the pictures that were found. Openverse makes the small copy of a picture when it is
	 * first asked for, which can take seconds and doesn't always work out.
	 */
	let {
		src,
		loaded,
		onsettle
	}: {
		src: string;
		/** It is there, and needn't be waited for */
		loaded: boolean;
		/** Called with whether it came */
		onsettle: (came: boolean) => void;
	} = $props();

	/** How long to wait for it, and before asking again, in milliseconds */
	const PATIENCE = 10_000;
	const PAUSE = 1000;

	let attempt = $state(1);
	let pause: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (loaded) return;
		const patience = setTimeout(() => onsettle(false), PATIENCE);
		return () => clearTimeout(patience);
	});

	$effect(() => () => clearTimeout(pause));

	function failed() {
		if (attempt > 1) onsettle(false);
		else pause = setTimeout(() => attempt++, PAUSE);
	}
</script>

{#if !loaded}<span class="coming"></span>{/if}
{#key attempt}
	<img
		{src}
		class={{ loaded }}
		referrerpolicy="origin"
		alt=""
		onload={() => onsettle(true)}
		onerror={failed}
	/>
{/key}

<style>
	.coming,
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	/* Like the ones that stand in for the results themselves */
	.coming {
		background: rgb(0 0 0 / 0.12);
		animation: coming 1.2s ease-in-out infinite alternate;
	}

	@keyframes coming {
		to {
			opacity: 0.3;
		}
	}

	img {
		object-fit: cover;
		opacity: 0;
		transition: opacity var(--quick) var(--ease-out);
	}

	.loaded {
		opacity: 1;
	}
</style>
