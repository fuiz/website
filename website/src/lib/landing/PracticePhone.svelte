<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Check from '~icons/ui/check';
	import PhoneFrame from './PhoneFrame.svelte';

	/** The one phone of somebody practicing, just after a right answer. */
</script>

<div class="phone" inert aria-hidden="true">
	<PhoneFrame colour="var(--correct)">
		<div class="screen">
			<div class="told">
				<span class="sign"><Check height="60%" width="60%" /></span>
				<strong>{m.thats_correct()}</strong>
				<span>{m.example_koala()}</span>
			</div>
			<span class="next">{m.next()}</span>
		</div>
	</PhoneFrame>
</div>

<style>
	.phone {
		/* As wide as each of the two of a team beside it */
		width: min(11.5em, (100% - 1em) / 2);
		margin: 0 auto;
		aspect-ratio: 0.5;
	}

	.screen {
		display: flex;
		flex-direction: column;
		height: 100%;
		color: #fff;
		text-align: center;
	}

	.told {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5em;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.sign {
		display: grid;
		place-items: center;
		width: min(4.6em, 60%);
		aspect-ratio: 1;
		border-radius: 1em;
		background: #fff;
		color: var(--correct);
		box-shadow: 0 0.25em 0 color-mix(in srgb, var(--correct) 62%, black);
	}

	strong {
		margin-top: 0.4em;
		font-size: 1.15em;
	}

	.next {
		padding: 0.5em;
		border-radius: 0.6em;
		background: #fff;
		color: var(--palette-dark);
		font-weight: 700;
	}

	@media (width <= 43.75rem) {
		.phone {
			font-size: min(0.85em, 3.4vw);
		}
	}
</style>
