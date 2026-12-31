import type Temml from 'temml';

let temml: typeof Temml | undefined;
let coming: Promise<typeof Temml> | undefined;

/** What draws maths, if it is already here */
export const drawer = () => temml;

/** Brings what draws maths, which hardly any quiz needs. */
export function loadDrawer(): Promise<typeof Temml> {
	coming ??= Promise.all([import('temml'), import('./maths.css')])
		.then(([module]) => {
			temml = module.default;
			return temml;
		})
		.catch((error) => {
			// Offline for a moment: the next one to need it tries again
			coming = undefined;
			throw error;
		});
	return coming;
}
