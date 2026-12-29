<script lang="ts">
	import Check from '~icons/custom/check';
	import Close from '~icons/custom/close';
	import HourglassBottom from '~icons/material-symbols/hourglass-bottom';
	import HourglassTop from '~icons/material-symbols/hourglass-top';
	import MoreHoriz from '~icons/material-symbols/more-horiz';
	import TvOutline from '~icons/material-symbols/tv-outline';

	type Variant =
		| 'correct'
		| 'partial'
		| 'wrong'
		| 'recorded'
		| 'time-up'
		| 'waiting-others'
		| 'waiting-host'
		| 'look';

	let {
		variant,
		captionMaxWidth = '10ch',
		onColour = false,
		compact = false,
		children
	}: {
		variant: Variant;
		captionMaxWidth?: string;
		/**
		 * Whether the screen behind has flooded with the sign's own colour. The
		 * sign turns white, the icon takes the colour, and it gains a lip to
		 * stand off the background.
		 */
		onColour?: boolean;
		/** Beside its words on a phone held sideways, leaving room for what follows */
		compact?: boolean;
		children: import('svelte').Snippet;
	} = $props();

	const signs: Record<Variant, { color: string }> = {
		correct: { color: 'var(--correct)' },
		// The recap's colour for it: right, but paler than a full hit.
		partial: { color: 'color-mix(in srgb, var(--correct) 55%, var(--surface))' },
		wrong: { color: 'var(--incorrect)' },
		// Taken in rather than marked, so a tick without the colour of a right answer.
		recorded: { color: 'var(--secondary)' },
		// Not a wrong answer, so not the wrong colour: the time simply ran out.
		'time-up': { color: 'var(--tertiary)' },
		'waiting-others': { color: 'var(--tertiary)' },
		'waiting-host': { color: 'var(--secondary)' },
		look: { color: 'var(--secondary)' }
	};
</script>

<div class="container" class:compact>
	<div
		class="placard"
		data-keep="sign"
		data-keep-by="width"
		data-appear
		class:on-colour={onColour}
		class:pale={variant === 'partial'}
		style:--sign-color={signs[variant].color}
		aria-hidden="true"
	>
		{#if variant === 'correct' || variant === 'partial' || variant === 'recorded'}
			<Check />
		{:else if variant === 'wrong'}
			<Close />
		{:else if variant === 'time-up'}
			<HourglassBottom />
		{:else if variant === 'waiting-others'}
			<MoreHoriz />
		{:else if variant === 'look'}
			<TvOutline />
		{:else}
			<HourglassTop />
		{/if}
	</div>
	<div class="caption" data-keep="caption" data-appear style:--cap-max={captionMaxWidth} role="heading" aria-level="2" data-spoken>
		{@render children()}
	</div>
</div>

<style>
	.container {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
	}

	@media (orientation: landscape) and (max-height: 30em) {
		.container.compact {
			flex-direction: row;
			text-align: start;
			--sign-max: 3.5em;
		}

		.container.compact .placard {
			border-radius: 1rem;
		}
	}

	.placard {
		display: flex;
		align-items: center;
		justify-content: center;
		/* Full size on a phone of ordinary height, smaller on a short one so the
		   card below it stays on screen. */
		--sign-size: min(var(--sign-max, 8em), 18dvh);
		width: var(--sign-size);
		height: var(--sign-size);
		background: var(--sign-color);
		border-radius: 1.5rem;
		color: #fff;
	}

	.placard.pale {
		color: var(--on-surface);
	}

	/* Turns white as the colour reaches it, with one pop. */
	.placard.on-colour {
		--deep: color-mix(in srgb, var(--sign-color) 62%, black);
		background: #fff;
		color: var(--sign-color);
		box-shadow: 0 0.35em 0 var(--deep);
		animation: on-colour 360ms 30ms var(--ease-out) both;
	}

	@keyframes on-colour {
		0% {
			transform: none;
			background: var(--sign-color);
			color: #fff;
			box-shadow: 0 0 0 var(--deep);
		}
		40% {
			transform: scale(1.06);
			background: #fff;
			color: var(--sign-color);
		}
		100% {
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.placard.on-colour {
			animation: none;
		}
	}

	.placard :global(svg) {
		width: calc(var(--sign-size) * 0.6);
		height: calc(var(--sign-size) * 0.6);
	}

	.caption {
		font-size: 1.4em;
		font-weight: bold;
		text-align: center;
		max-width: var(--cap-max);
		text-wrap: balance;
	}
</style>
