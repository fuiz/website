/**
 * Keeps the screen on while a game is open. A phone left alone between questions would
 * otherwise lock and drop out of the game, and a projector's laptop would go dark.
 * Browsers that can't, or won't on a low battery, carry on as before.
 */
export function keepAwake(): () => void {
	let stopped = false;
	let lock: WakeLockSentinel | undefined;

	async function hold() {
		if (stopped || document.visibilityState !== 'visible') return;
		if (lock && !lock.released) return;
		try {
			const held = await navigator.wakeLock?.request('screen');
			if (stopped) await held?.release();
			else lock = held;
		} catch {
			// Refused, so the device's own settings apply
		}
	}

	// The browser lets go whenever the page is hidden, and doesn't take hold again by itself.
	document.addEventListener('visibilitychange', hold);
	void hold();

	return () => {
		stopped = true;
		document.removeEventListener('visibilitychange', hold);
		void lock?.release();
	};
}
