import type { State } from '.';

/**
 * The player's answer to the question being played, kept through a refresh or a dropped
 * connection. The server never sends it back, so without this a player who had answered
 * would be asked again, and then told that their time ran out.
 */
export type OwnAnswer = {
	code: string;
	index: number;
	/** The slide's type, as the key it has in the state. */
	kind: string;
	answered?: unknown;
	/** The ideas put into a brainstorm, before the votes. */
	contributed?: unknown;
	/** When it was given, in milliseconds. */
	at: number;
};

/** Codes are handed out again, so an old answer is no use to a later game. */
const KEEP_MS = 60 * 60 * 1000;

/** An answer sent this shortly before the connection dropped may not have arrived. */
const UNSURE_MS = 10 * 1000;

function slideOf(state: State | undefined) {
	if (state === undefined || !('Slide' in state)) return undefined;
	const slide = state.Slide as Record<string, unknown>;
	const [kind, phase] = Object.entries(slide)[0];
	return { index: state.index, slide, kind, phase };
}

/** What to keep from a screen, or `undefined` when there is no answer on it. */
export function ownAnswer(
	code: string,
	state: State | undefined,
	kept: OwnAnswer | undefined,
	now: number
): OwnAnswer | undefined {
	const current = slideOf(state);
	if (current === undefined) return undefined;
	const { index, slide, kind } = current;
	const { answered, contributed } = slide;
	if (answered === undefined && contributed === undefined) return undefined;
	const same =
		kept?.code === code &&
		kept.index === index &&
		kept.kind === kind &&
		(kept.answered === undefined) === (answered === undefined);
	return { code, index, kind, answered, contributed, at: same ? kept.at : now };
}

/** Puts a kept answer back on a screen of the same question that has come without it. */
export function withOwnAnswer(
	code: string,
	state: State,
	kept: OwnAnswer | undefined,
	now: number
): State {
	const current = slideOf(state);
	if (kept === undefined || current === undefined || !('Slide' in state)) return state;
	const { index, slide, kind, phase } = current;
	if (kept.code !== code || kept.index !== index || kept.kind !== kind) return state;
	if (now - kept.at > KEEP_MS) return state;
	// Before the answers are open, this is another game's question.
	const open =
		phase !== 'SlideAnnouncement' &&
		(phase !== 'QuestionAnnouncement' || slide.accept_answers === true);
	if (!open) return state;

	const restored: Record<string, unknown> = {
		...slide,
		answered: slide.answered ?? kept.answered,
		contributed: slide.contributed ?? kept.contributed
	};
	// The results alone don't say that several answers could be picked.
	if (kind === 'MultipleChoice' && Array.isArray(kept.answered)) {
		restored.answer_mode = 'MultipleAnswers';
	}
	return { ...state, Slide: restored as typeof state.Slide };
}

/** Whether an answer can be counted on to have reached the server before a drop at `now`. */
export function arrived(kept: OwnAnswer, now: number): boolean {
	return now - kept.at > UNSURE_MS;
}

const KEY = 'own_answer';

/**
 * The other games this browser has open keep their own, in their tabs. A tab closed by mistake
 * and opened again has nothing but the last one given in any of them.
 */
const stores = [() => sessionStorage, () => localStorage];

export function readOwnAnswer(): OwnAnswer | undefined {
	try {
		for (const store of stores) {
			const kept = JSON.parse(store().getItem(KEY) ?? 'null');
			if (kept) return kept;
		}
	} catch {
		// Storage is blocked, so nothing was kept
	}
	return undefined;
}

export function writeOwnAnswer(answer: OwnAnswer | undefined) {
	try {
		for (const store of stores) {
			if (answer === undefined) store().removeItem(KEY);
			else store().setItem(KEY, JSON.stringify(answer));
		}
	} catch {
		// Storage is blocked or full; the game goes on without
	}
}
