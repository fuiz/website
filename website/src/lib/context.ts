import { getContext, setContext } from 'svelte';

/**
 * Svelte's `createContext` for something a component can do without: reading it where nothing
 * above provides it, as on the component gallery, gives `undefined` instead of an error.
 */
export function createOptionalContext<T>(): [get: () => T | undefined, set: (context: T) => T] {
	const key = Symbol();
	return [() => getContext<T | undefined>(key), (context) => setContext(key, context)];
}
