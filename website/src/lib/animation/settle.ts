import { backTo, delayOf, isInView, Named, type Place, type SizedBy, seenSize } from './places';

/** How long things take to get to their new place, to appear, to leave and to grow */
const MOVE_MS = 380;
const APPEAR_MS = 240;
const LEAVE_MS = 150;
const GROW_MS = 700;
const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

type Seen = { element: HTMLElement; place: Place };

/** The picture a thing is, or is a frame around. */
const pictureOf = (element: HTMLElement) =>
	element instanceof HTMLImageElement
		? element
		: element.querySelector<HTMLImageElement>(':scope > img');

const hasOwnText = (element: HTMLElement) =>
	[...element.childNodes].some(
		(node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
	);

/** The innermost element that holds all of the text, as only that has the size it is read at. */
function textOf(element: HTMLElement): HTMLElement {
	const [only, ...others] = element.children;
	if (hasOwnText(element) || others.length > 0 || !(only instanceof HTMLElement)) return element;
	return textOf(only);
}

function sizedBy(element: HTMLElement, from: Place, to: Place): SizedBy {
	if ('stretch' in element.dataset) return 'box';
	if (element.dataset.keepBy === 'width' || pictureOf(element)) return 'picture';
	// A button as wide as before stays that wide, whatever the size of the text in it
	const isAsWide = Math.abs(from.width / to.width - 1) < 0.02;
	return isAsWide && !hasOwnText(textOf(element)) ? 'nothing' : 'text';
}

/** `like` is where the same picture was, whose shape is known should this one still be loading. */
function placeOf(element: HTMLElement, like?: Place): Place | undefined {
	const box = element.getBoundingClientRect();
	if (box.width === 0 || box.height === 0) return undefined;
	let size: { width: number; height: number } = box;
	if (element instanceof HTMLImageElement) {
		const natural = { width: element.naturalWidth, height: element.naturalHeight };
		size = seenSize(box, natural.width > 0 ? natural : like);
	}
	const { opacity, backgroundColor } = getComputedStyle(element);
	// Still on its way somewhere, it is seen at another size than its text says
	const scale = element.offsetWidth ? box.width / element.offsetWidth : 1;
	return {
		x: box.left + box.width / 2,
		// What grows at its foot is still where its top was
		y: element.dataset.keepBy === 'top' ? box.top : box.top + box.height / 2,
		width: size.width,
		height: size.height,
		fontSize: parseFloat(getComputedStyle(textOf(element)).fontSize) * scale,
		opacity: Number(opacity),
		background: backgroundColor
	};
}

export const isStill = () =>
	document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Without a screen that is still on its way out, which Svelte makes inert. A root that is
 * itself inert, like a picture of the game, has all that is in it.
 */
const marked = (root: ParentNode, mark: string) =>
	[...root.querySelectorAll<HTMLElement>(`[${mark}]`)].filter((element) => {
		const inert = element.closest('[inert]');
		return !inert || inert.contains(root);
	});

/** What was started here, to be stopped before measuring where a thing really is. */
const running = new WeakMap<Element, Animation>();

function animate(
	element: HTMLElement,
	keyframes: PropertyIndexedKeyframes,
	options: KeyframeAnimationOptions
) {
	running.get(element)?.cancel();
	const animation = element.animate(keyframes, { easing: EASE, ...options });
	running.set(element, animation);
	return animation;
}

/** What is on the screen now and may be on the next. */
export function lookAround(root: ParentNode): Named<Seen> {
	const view = { width: innerWidth, height: innerHeight };
	const before = new Named<Seen>();
	for (const element of marked(root, 'data-keep')) {
		const place = placeOf(element);
		if (place && isInView(place, view)) before.add(element.dataset.keep ?? '', { element, place });
	}
	return before;
}

/** Sets everything on the new screen moving from how it was `before`; see `carryOver`. */
export function settle(root: ParentNode, before: Named<Seen>) {
	const kept = new Map<HTMLElement, Seen>();
	for (const element of marked(root, 'data-keep')) {
		const seen = before.take(element.dataset.keep ?? '');
		if (seen) kept.set(element, seen);
	}
	const appearing = new Set(marked(root, 'data-appear').filter((element) => !kept.has(element)));
	const growing = marked(root, 'data-grow');
	const dropping = marked(root, 'data-drop');

	// Everything is measured before anything moves: a thing on its way takes up other room.
	for (const element of kept.keys()) running.get(element)?.cancel();
	const moves = [...kept].map(([element, { place }]) => ({
		element,
		from: place,
		to: placeOf(element, place)
	}));
	const lengths = growing.map((bar) => ({ bar, ...growthOf(bar) }));
	const fitting = scrollersOf([...kept.keys(), ...appearing]).filter(
		(scroller) => scroller.scrollHeight <= scroller.clientHeight
	);

	const shifts = new Map<Element, { x: number; y: number }>();
	for (const { element, from, to } of moves) {
		if (!to) continue;
		// What is in something that moves is taken along, and has only the rest to go itself
		let around = element.parentElement;
		while (around && !shifts.has(around)) around = around.parentElement;
		const { x, y } = (around && shifts.get(around)) ?? { x: 0, y: 0 };
		shifts.set(element, { x: from.x - to.x, y: from.y - to.y });
		move(element, { ...from, x: from.x - x, y: from.y - y }, to);
	}
	for (const element of appearing) {
		const isWithin = element.parentElement?.closest<HTMLElement>('[data-appear]');
		if (!isWithin || !appearing.has(isWithin)) appear(element);
	}
	for (const { bar, shift, radius } of lengths) grow(bar, shift, radius);
	for (const element of dropping) drop(element);

	const holder = root.querySelector<HTMLElement>('[data-holds]');
	const held = holder && before.take(holder.dataset.holds ?? '');
	if (held) putAway(held, holder);
	const replacing = root.querySelector<HTMLElement>('[data-replaces]');
	const replaced = replacing && before.take(replacing.dataset.replaces ?? '');
	if (replaced) putAway(replaced, undefined);

	// Things on their way can reach past the end of a screen that has no need to scroll.
	for (const scroller of fitting) {
		scroller.animate({ overflowY: ['hidden', 'hidden'] }, { duration: GROW_MS });
	}
}

/** Everything around these that scrolls when it has to. */
function scrollersOf(elements: HTMLElement[]): HTMLElement[] {
	const seen = new Set<HTMLElement>();
	for (const element of elements) {
		let around = element.parentElement;
		while (around && !seen.has(around)) {
			seen.add(around);
			around = around.parentElement;
		}
	}
	return [...seen].filter((element) => getComputedStyle(element).overflowY === 'auto');
}

function move(element: HTMLElement, from: Place, to: Place) {
	const transform = backTo(from, to, sizedBy(element, from, to));
	const keyframes: PropertyIndexedKeyframes = {};
	if (transform) keyframes.transform = [transform, 'none'];
	if (Math.abs(from.opacity - to.opacity) > 0.01) keyframes.opacity = [from.opacity, to.opacity];
	// Only plain bars: anything with words on it would go through colours they can't be read on
	if ('stretch' in element.dataset && from.background !== to.background) {
		keyframes.backgroundColor = [from.background, to.background];
	}
	if (Object.keys(keyframes).length > 0) animate(element, keyframes, { duration: MOVE_MS });
}

function appear(element: HTMLElement) {
	animate(
		element,
		{
			opacity: [0, Number(getComputedStyle(element).opacity)],
			transform: ['translateY(0.5em)', 'none']
		},
		{ duration: APPEAR_MS, delay: delayOf(element.dataset.appear), fill: 'backwards' }
	);
}

/** How far a bar's tip is from where it starts, and how round the bar is. */
function growthOf(bar: HTMLElement): { shift: string | undefined; radius: string } {
	const style = getComputedStyle(bar);
	const isUp = bar.dataset.grow === 'up';
	const length = isUp ? bar.offsetHeight : bar.offsetWidth;
	const distance = length - (parseFloat(isUp ? style.minHeight : style.minWidth) || 0);
	const { borderTopLeftRadius: radius } = style;
	if (distance < 1) return { shift: undefined, radius };
	if (isUp) return { shift: `translateY(${distance}px)`, radius };
	return { shift: `translateX(${style.direction === 'rtl' ? distance : -distance}px)`, radius };
}

/** The bar slides out from behind its start, so its rounded tip and its number keep their shape. */
function grow(bar: HTMLElement, shift: string | undefined, radius: string) {
	const parent = bar.parentElement;
	if (!parent || !shift) return;
	const clip = `inset(0 round ${radius})`;
	animate(parent, { clipPath: [clip, clip] }, { duration: GROW_MS });
	for (const element of parent.children) {
		if (element instanceof HTMLElement) {
			animate(element, { transform: [shift, 'none'] }, { duration: GROW_MS });
		}
	}
}

function drop(element: HTMLElement) {
	const { translate, opacity } = getComputedStyle(element);
	const [x, y = '0px'] = translate.split(' ');
	animate(
		element,
		{ translate: [`${x} calc(${y} - 1.5em)`, translate], opacity: [0, Number(opacity)] },
		{ duration: APPEAR_MS, delay: delayOf(element.dataset.drop), fill: 'backwards' }
	);
}

/** Shrinks what is no longer on the screen towards the button that brings it back, or fades it. */
function putAway({ element, place }: Seen, holder: Element | undefined) {
	if (element.isConnected) return;
	const width = `${place.width}px`;
	const height = `${place.height}px`;
	Object.assign(element.style, {
		position: 'fixed',
		left: `${place.x - place.width / 2}px`,
		top: `${place.y - place.height / 2}px`,
		width,
		height,
		margin: '0',
		pointerEvents: 'none',
		zIndex: '10'
	});
	element.setAttribute('aria-hidden', 'true');
	document.body.append(element);
	let animation: Animation;
	if (holder) {
		const box = holder.getBoundingClientRect();
		const x = box.left + box.width / 2 - place.x;
		const scale = box.width / place.width;
		// Towards the button but no higher than it was: the question is in between
		element.style.transformOrigin = 'top';
		animation = element.animate(
			{ transform: ['none', `translateX(${x}px) scale(${scale})`], opacity: [1, 0] },
			{ duration: LEAVE_MS * 2, easing: EASE }
		);
	} else {
		animation = element.animate({ opacity: [1, 0] }, { duration: LEAVE_MS });
	}
	const remove = () => element.remove();
	animation.finished.then(remove, remove);
}
