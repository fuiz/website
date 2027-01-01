/** Saves something made here as a file, as if it was downloaded. */
export function downloadBlob(blobs: BlobPart[], name: string, options?: FilePropertyBag) {
	const file = new File(blobs, name, options);
	const url = URL.createObjectURL(file);

	const link = document.createElement('a');
	link.style.display = 'none';
	link.href = url;
	link.download = file.name;
	document.body.appendChild(link);
	link.click();

	document.body.removeChild(link);
	// Safari only starts reading the file after the click is over
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
