/** Where an item of a list sits, in pixels from the top of the list. */
export type Slot = { top: number; height: number };

/** The list with one item moved to another place. */
export function moved<T>(items: readonly T[], from: number, to: number): T[] {
	const next = [...items];
	next.splice(to, 0, ...next.splice(from, 1));
	return next;
}

/**
 * The place an item dragged `by` pixels has come to: past every item whose middle its leading
 * edge has crossed, so a small item doesn't have to travel the whole of a tall one.
 */
export function placeOf(slots: readonly Slot[], from: number, by: number): number {
	const { top, height } = slots[from];
	const middle = (slot: Slot) => slot.top + slot.height / 2;
	if (by > 0) {
		let to = from;
		while (to + 1 < slots.length && top + height + by > middle(slots[to + 1])) to++;
		return to;
	}
	let to = from;
	while (to > 0 && top + by < middle(slots[to - 1])) to--;
	return to;
}

/** How far each item steps aside to open the dragged one's new place, in pixels. */
export function stepsAside(slots: readonly Slot[], from: number, to: number): number[] {
	const gap = slots.length > 1 ? slots[1].top - slots[0].top - slots[0].height : 0;
	const room = slots[from].height + gap;
	return slots.map((_, index) => {
		if (index > from && index <= to) return -room;
		if (index < from && index >= to) return room;
		return 0;
	});
}
