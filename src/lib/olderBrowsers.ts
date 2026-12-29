/**
 * The few newer functions the site uses that an iPad on iPadOS 15 lacks. Without them the
 * library, some questions and cloud sync stop with an error there.
 */
export function fillInForOlderBrowsers() {
	if (!Array.prototype.toSorted) {
		Object.defineProperty(Array.prototype, 'toSorted', {
			value(this: unknown[], compare?: (a: unknown, b: unknown) => number) {
				return this.slice().sort(compare);
			},
			configurable: true,
			writable: true
		});
	}
	if (!AbortSignal.timeout) {
		AbortSignal.timeout = (ms) => {
			const controller = new AbortController();
			setTimeout(
				() => controller.abort(new DOMException('The operation timed out.', 'TimeoutError')),
				ms
			);
			return controller.signal;
		};
	}
}
