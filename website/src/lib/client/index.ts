import init from './generated/client';
import type { Fuiz, Quiz } from './generated/types';

export {
	ConnectionSession,
	HostSession,
	Past,
	PlayerSession,
	PracticeSession,
	Role
} from './generated/client';
export type * from './generated/types';

const ATTEMPTS = 3;
const PAUSE_MS = 1_000;

export type Loaded =
	| 'ready'
	/** The connection didn't let it through. */
	| 'unreachable'
	/** Some browsers, old or set to be extra strict, don't run anything like it. */
	| 'unsupported';

let loading: Promise<Loaded> | undefined;

async function load(): Promise<Loaded> {
	for (let attempt = 1; ; attempt++) {
		try {
			await init();
			return 'ready';
		} catch (error) {
			// Fetching gives a `TypeError` when it fails, and running it something else
			if (typeof WebAssembly === 'undefined' || !(error instanceof TypeError)) return 'unsupported';
			if (attempt === ATTEMPTS) break;
			await new Promise((resolve) => setTimeout(resolve, attempt * PAUSE_MS));
		}
	}
	loading = undefined;
	return 'unreachable';
}

/**
 * Gets the part of Fuiz that follows a live game, what each message from the server means for
 * the screen and what to send back, and that takes someone through a quiz alone. It is written in Rust, in the `client` folder at the top of
 * the repository, so that other apps can do with the same one, and `client/build.sh` puts it
 * here. No session can be made before this is there.
 */
export function loadClient(): Promise<Loaded> {
	loading ??= load();
	return loading;
}

/**
 * A quiz as every page shows it. A slide from a newer version, which this one can't read, leaves
 * an empty one in its place, so that the others keep their numbers.
 */
export const quizFrom = ({ title, slides }: Quiz): Fuiz => ({
	title,
	slides: slides.map((slide) => slide ?? { InfoSlide: { title: '', body: '', duration: null } })
});
