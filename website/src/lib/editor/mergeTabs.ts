/**
 * Brings together what two tabs did to the same quiz. Both began with the same version of it, so
 * whatever is different from that one was changed. Nothing a tab wrote is dropped: a question
 * changed in one and deleted in the other stays, and `apart` tells when both changed the same
 * thing, for which the other version has to be kept as well.
 */

import { canonicalize } from '$lib/quiz/canonicalize';
import { addIds, removeIds } from '$lib/quiz/ids';
import { newId } from '$lib/text/typing';
import {
	type Base64Media,
	type GenericFuizConfig,
	type GenericIdlessFuizConfig,
	type GenericSlide,
	getQuestionType
} from '$lib/types';
import { slideBody } from './convert';
import { same } from './history';

type Picture = Base64Media | undefined;
export type Quiz = GenericFuizConfig<Picture>;
type Question = GenericSlide<Picture>;
type Id = Question['id'];
type Body = Record<string, unknown>;

/** What another tab made of a quiz, its questions called what they are called here. */
export type Change = { before: Quiz; after: Quiz };

/** Leaves out what says nothing about the quiz: what is unset, and the sum of a picture. */
function tidy(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(tidy);
	if (typeof value !== 'object' || value === null) return value;
	return Object.fromEntries(
		Object.entries(value)
			.filter(([key, inner]) => inner !== undefined && key !== 'hash')
			.map(([key, inner]) => [key, tidy(inner)])
	);
}

/** Just what a question says, to compare. */
const saying = (slide: Question): unknown =>
	tidy(canonicalize(removeIds({ title: '', slides: [slide] })).slides[0]);

/** Whether two questions say the same, whatever their answers are called here. */
export const alike = (a: Question, b: Question): boolean => a === b || same(saying(a), saying(b));

/**
 * Finds out which question is which in a stored quiz, where they have no ids. One taken for
 * another or for a new one does no harm: at worst it counts as changed, or as another question.
 */
export function changeOf(before: Quiz, stored: GenericIdlessFuizConfig<Picture>): Change {
	const slides = addIds(stored).slides;
	const theirs = slides.map(saying);
	const ours = before.slides.map(saying);
	const ids: (Id | undefined)[] = slides.map(() => undefined);
	const left = new Set(ours.keys());
	const pair = (isIt: (here: number, there: number) => boolean) => {
		for (const there of ids.keys()) {
			if (ids[there] !== undefined) continue;
			const here = [...left].find((at) => isIt(at, there));
			if (here === undefined) continue;
			ids[there] = before.slides[here].id;
			left.delete(here);
		}
	};
	const title = (slide: Question) => slideBody(slide).title.trim();
	pair((here, there) => here === there && same(ours[here], theirs[there]));
	pair((here, there) => same(ours[here], theirs[there]));
	pair(
		(here, there) =>
			title(slides[there]) !== '' && title(before.slides[here]) === title(slides[there])
	);
	// What is left was written anew. Which one it was shows by the one it follows.
	pair((here, there) => {
		if (here === 0 || there === 0) return here === there;
		return before.slides[here - 1].id === ids[there - 1];
	});
	const byId = new Map(before.slides.map((slide, i) => [slide.id, { slide, says: ours[i] }]));
	return {
		before,
		after: {
			title: stored.title,
			slides: slides.map((slide, i) => {
				const id = ids[i] ?? newId();
				const known = byId.get(id);
				// The very same one, which is quicker to compare than its picture
				return known && same(known.says, theirs[i]) ? known.slide : { ...slide, id };
			})
		}
	};
}

/** What goes without the rest of a question, so that two tabs can each change one of them. */
const ON_ITS_OWN = ['title', 'media', 'introduce_question', 'time_limit', 'points_awarded'];

/** The parts of a question that are chosen between as one. */
function partsOf(slide: Question): string[][] {
	const keys = Object.keys(slideBody(slide));
	// Where to put the pin depends on the picture
	const alone = ON_ITS_OWN.filter((key) => !('Pin' in slide && key === 'media'));
	return [...alone.map((key) => [key]), keys.filter((key) => !alone.includes(key))];
}

function mergeQuestion(
	before: Question,
	here: Question,
	there: Question
): { slide: Question; apart: boolean } {
	if (before === there) return { slide: here, apart: false };
	const [was, mine, theirs] = [before, here, there].map(saying);
	if (same(was, theirs) || same(mine, theirs)) return { slide: here, apart: false };
	if (same(was, mine)) return { slide: there, apart: false };
	const kind = getQuestionType(here);
	if (!kind || kind !== getQuestionType(before) || kind !== getQuestionType(there)) {
		return { slide: here, apart: true };
	}
	const [bodyWas, bodyMine, bodyTheirs] = [was, mine, theirs].map(
		(slide) => (slide as Record<string, Body>)[kind]
	);
	const body = { ...slideBody(here) } as unknown as Body;
	const taken = slideBody(there) as unknown as Body;
	let apart = false;
	for (const keys of partsOf({ [kind]: { ...taken, ...body }, id: 0 } as unknown as Question)) {
		const pick = (from: Body) => keys.map((key) => from[key]);
		if (same(pick(bodyWas), pick(bodyTheirs)) || same(pick(bodyMine), pick(bodyTheirs))) continue;
		if (!same(pick(bodyWas), pick(bodyMine))) {
			apart = true;
			continue;
		}
		for (const key of keys) body[key] = taken[key];
	}
	return { slide: { ...here, [kind]: body } as Question, apart };
}

/** Makes the change of another tab to the quiz as it is here. */
export function applyChange({ before, after }: Change, here: Quiz): { quiz: Quiz; apart: boolean } {
	let apart = false;
	let title = here.title;
	if (after.title !== before.title && after.title !== here.title) {
		if (here.title === before.title) title = after.title;
		else apart = true;
	}

	const byId = ({ slides }: Quiz) => new Map(slides.map((slide) => [slide.id, slide]));
	const [was, mine, theirs] = [byId(before), byId(here), byId(after)];
	const merged = new Map<Id, Question>();
	for (const id of new Set([...mine.keys(), ...theirs.keys()])) {
		const [old, ours, other] = [was.get(id), mine.get(id), theirs.get(id)];
		if (old && ours && other) {
			const question = mergeQuestion(old, ours, other);
			merged.set(id, question.slide);
			apart ||= question.apart;
			continue;
		}
		const only = ours ?? other;
		// One that was there is gone from the other side, which only counts if nobody changed it
		if (only && !(old && alike(old, only))) merged.set(id, only);
	}

	const inAll = (id: Id) => was.has(id) && mine.has(id) && theirs.has(id);
	const [orderWas, orderHere, orderThere] = [was, mine, theirs].map((slides) =>
		[...slides.keys()].filter(inAll)
	);
	const movedThere = !same(orderWas, orderThere);
	if (movedThere && !same(orderWas, orderHere) && !same(orderHere, orderThere)) apart = true;
	const isTheirs = movedThere && same(orderWas, orderHere);
	const [first, second] = isTheirs ? [theirs, mine] : [mine, theirs];
	const order = [...first.keys()].filter((id) => merged.has(id));
	// Those only the other side has go behind the one they follow there
	let place = 0;
	for (const id of second.keys()) {
		if (!merged.has(id)) continue;
		if (!first.has(id)) order.splice(place, 0, id);
		place = order.indexOf(id) + 1;
	}
	return {
		quiz: { title, slides: order.flatMap((id) => merged.get(id) ?? []) },
		apart
	};
}
