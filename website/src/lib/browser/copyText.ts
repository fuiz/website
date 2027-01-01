/**
 * Copies text that may still be on its way, and says whether that worked. Safari lets a
 * page copy only while it handles the click, so the clipboard is handed the promise.
 */
export async function copyText(text: string | Promise<string>): Promise<boolean> {
	try {
		if (typeof text !== 'string' && typeof ClipboardItem !== 'undefined') {
			const blob = text.then((value) => new Blob([value], { type: 'text/plain' }));
			// reported by the write below; without this it would also count as unhandled
			blob.catch(() => {});
			await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
			// not every browser refuses the write when what it waits for fails
			await blob;
		} else {
			await navigator.clipboard.writeText(await text);
		}
		return true;
	} catch (error) {
		console.error('Failed to copy', error);
		return false;
	}
}
