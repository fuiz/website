/**
 * How long until the server has something new to say, going by its last message: it moves on
 * from each part of a slide that has a time limit when the time is up. Without a limit it is
 * up to the host, and that gives `undefined`.
 */
export function wordDue(message: object): number | undefined {
	const [kind, content] = Object.entries(message)[0] ?? [];
	if (kind === 'Game' || typeof content !== 'object' || content === null) return undefined;
	const [phase] = Object.values(content) as ({ duration?: number | null } | null)[];
	const left = phase?.duration;
	return typeof left === 'number' && left > 0 ? left : undefined;
}
