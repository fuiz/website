<script lang="ts">
	let { audioUrl, volumeOn }: { audioUrl: string; volumeOn: boolean } = $props();

	let audio: HTMLAudioElement | undefined = $state();

	// Browsers refuse to start sound until the visitor has interacted with the page,
	// e.g. after the host reloads mid-game. When that happens, start on the next tap or key.
	const unlockEvents = ['pointerdown', 'keydown', 'touchend', 'click'] as const;

	$effect(() => {
		const element = audio;
		if (!element) return;

		// Muting goes through `muted` and pause: iOS Safari ignores `volume` entirely.
		element.muted = !volumeOn;
		if (!volumeOn) {
			element.pause();
			return;
		}

		let active = true;
		const retry = () => {
			// The first event of a tap doesn't count as one yet, so keep listening until it plays
			element.play().then(removeUnlock, () => {});
		};
		const removeUnlock = () => {
			for (const event of unlockEvents) window.removeEventListener(event, retry, true);
		};

		element.play().catch((error: unknown) => {
			if (active && error instanceof DOMException && error.name === 'NotAllowedError') {
				for (const event of unlockEvents) {
					window.addEventListener(event, retry, true);
				}
			}
		});

		return () => {
			active = false;
			removeUnlock();
			element.pause();
		};
	});
</script>

<!-- No autoplay attribute: playback starts from the effect above, so server-rendered
     HTML can't start the music before the page knows whether it should be on. -->
<audio bind:this={audio} loop preload="none" src={audioUrl}></audio>

<style>
	audio {
		display: none;
	}
</style>
