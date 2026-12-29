<script lang="ts">
	import NiceBackground from '$lib/layout/NiceBackground.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import LoadingCircle from './LoadingCircle.svelte';
</script>

<div class="root">
	<div class="fill">
		<NiceBackground>
			<div class="center" role="status">
				<span class="sr-only">{m.loading()}</span>
				<div class="spinner">
					<LoadingCircle borderWidth={8} />
				</div>
			</div>
		</NiceBackground>
	</div>
</div>

<style>
	.root {
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	.fill {
		flex: 1;
	}

	.center {
		height: 100%;
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.spinner {
		height: 40px;
		width: 40px;
		/* What is there within a moment needs none, which would only flash by */
		animation: appear var(--appear) var(--ease-out) 200ms backwards;
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}
</style>
