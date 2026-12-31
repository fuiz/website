<script lang="ts">
	let { checked }: { checked: boolean } = $props();
</script>

<span class={['container', { checked }]}>
	<span class="outline"></span>
	<span class="background"></span>
	<svg class="icon" viewBox="0 0 18 18" aria-hidden="true">
		<rect class="mark short" />
		<rect class="mark long" />
	</svg>
</span>

<style>
	.container {
		display: block;
		position: relative;
		width: 1em;
		height: 1em;
		margin: 0.125em;
		border-radius: 2px;
		flex-shrink: 0;
	}

	.outline,
	.background,
	.icon {
		position: absolute;
		inset: 0;
	}

	.outline,
	.background {
		border-radius: inherit;
	}

	.outline {
		border: 2px solid var(--on-surface-variant);
		box-sizing: border-box;
	}

	.background {
		background: var(--primary);
	}

	.icon {
		width: 100%;
		height: 100%;
		fill: var(--on-primary);
	}

	.background,
	.icon {
		opacity: 0;
		transform: scale(0.6);
		transition:
			transform var(--leave) var(--ease-out),
			opacity var(--leave) var(--ease-out);
	}

	.container.checked .background,
	.container.checked .icon {
		opacity: 1;
		transform: scale(1);
		transition:
			transform var(--appear) var(--ease-out),
			opacity 60ms var(--ease-out);
	}

	.mark {
		transform: scaleY(-1) translate(7px, -14px) rotate(45deg);
		transition-duration: var(--leave);
		transition-timing-function: var(--ease-out);
	}

	.container.checked .mark {
		transition-duration: var(--appear);
	}

	.short {
		width: 2px;
		height: 2px;
		transition-property: height;
	}

	.long {
		width: 2px;
		height: 2px;
		transition-property: width;
	}

	.container.checked .short {
		height: 5.657px;
	}

	.container.checked .long {
		width: 11.314px;
	}

	@media (prefers-reduced-motion: reduce) {
		.container :is(.background, .icon, .mark) {
			transition: none;
		}
	}

	@media (forced-colors: active) {
		.background {
			forced-color-adjust: none;
			background: Highlight;
		}

		.icon {
			fill: HighlightText;
		}
	}
</style>
