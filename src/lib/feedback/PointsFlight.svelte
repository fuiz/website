<script lang="ts">
	import { getLocale } from '$lib/paraglide/runtime';
	import { celebration } from './celebration';

	/**
	 * The points a right answer earned, as a big extruded number that rises
	 * from behind the result's sign and flies into the score, shrinking as it
	 * goes. It covers the player screen it is placed over and takes no clicks;
	 * the sign is the screen's `.placard` and the score its `.score-value`.
	 */
	let { points }: { points: number } = $props();

	// svelte-ignore state_referenced_locally
	const label = `+${points.toLocaleString(getLocale())}`;

	// The number rises in a window that ends at the sign's top edge, so it
	// comes up from behind the sign, then flies to the score.
	let path = $state<{ edge: number; sx: number; hy: number; tx: number; ty: number }>();

	function measure(node: HTMLElement) {
		const screen = node.parentElement;
		const sign = screen?.querySelector('.placard')?.getBoundingClientRect();
		const score = screen?.querySelector('.score-value')?.getBoundingClientRect();
		if (!sign || !score) return;
		const base = node.getBoundingClientRect();
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		const edge = sign.top - base.top;
		path = {
			edge,
			sx: sign.left + sign.width / 2 - base.left,
			hy: edge - 2.1 * rem,
			tx: score.left + score.width / 2 - base.left,
			ty: score.top + score.height / 2 - base.top
		};
	}
</script>

<div
	class="field"
	aria-hidden="true"
	style:--rise-at="{celebration.rise}ms"
	style:--travel="{celebration.travel}ms"
	style:--land="{celebration.land}ms"
	{@attach measure}
>
	{#if path}
		<div class="window" style:--edge="{path.edge}px">
			<span class="across" style:--sx="{path.sx}px" style:--tx="{path.tx}px">
				<span class="rise" style:--sy="{path.edge}px" style:--hy="{path.hy}px">
					<span class="climb" style:--dy="{path.ty - path.hy}px">
						<span class="number">{label}</span>
					</span>
				</span>
			</span>
		</div>
	{/if}
</div>

<style>
	.field {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 2;
	}

	.window {
		position: absolute;
		inset: 0 0 auto;
		height: var(--edge);
		overflow: hidden;
	}

	.across {
		position: absolute;
		left: 0;
		top: 0;
		translate: var(--sx) 0;
		animation: across 450ms var(--travel) var(--ease-out) both;
	}

	/* Starts centred just under the sign's edge, so all of it is hidden. */
	.rise {
		display: block;
		translate: 0 calc(var(--sy) + 1.5rem);
		animation: rise 450ms var(--rise-at) var(--ease-pop) both;
	}

	.climb {
		display: block;
		animation: climb 450ms var(--travel) cubic-bezier(0.55, 0, 0.8, 0.35) both;
	}

	/* White, with the result colour's deep shade as its extrusion, so it
	   stands off the flooded colour it rises over and the topbar it lands in. */
	.number {
		--deep: color-mix(in srgb, var(--correct) 55%, black);
		display: block;
		translate: -50% -50%;
		font-family: var(--alternative-font);
		font-size: 2.6rem;
		font-weight: 900;
		font-variant-numeric: tabular-nums;
		line-height: 1;
		white-space: nowrap;
		color: #fff;
		text-shadow:
			0 0.02em 0 var(--deep),
			0 0.04em 0 var(--deep),
			0 0.06em 0 var(--deep),
			0 0.08em 0 var(--deep),
			0 0.1em 0 var(--deep),
			0 0.25em 0.3em rgb(0 0 0 / 0.3);
		animation:
			shrink 450ms var(--travel) cubic-bezier(0.55, 0, 0.8, 0.35) forwards,
			absorb 120ms calc(var(--land) - 120ms) ease-in forwards;
	}

	@keyframes across {
		to {
			translate: var(--tx) 0;
		}
	}

	@keyframes rise {
		to {
			translate: 0 var(--hy);
		}
	}

	@keyframes climb {
		from {
			translate: 0 0;
		}
		to {
			translate: 0 var(--dy);
		}
	}

	@keyframes shrink {
		to {
			scale: 0.4;
		}
	}

	@keyframes absorb {
		to {
			opacity: 0;
		}
	}

	/* Without motion the score simply counts; nothing flies. */
	@media (prefers-reduced-motion: reduce) {
		.field {
			display: none;
		}
	}
</style>
