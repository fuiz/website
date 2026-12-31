/** A picture that was found, free of any rights, so that nobody has to be credited for it */
export type FoundPicture = {
	title: string;
	/** Its width over its height */
	shape: number;
	/** Where it is, to pick it from the others and to put into a quiz. Both let any site read them. */
	small: string;
	large: string;
};

export type FoundPictures = { pictures: FoundPicture[]; more: boolean };

/** What Openverse says of a picture, as far as it matters here */
export type OpenversePicture = {
	id: string;
	title: string | null;
	url: string;
	width: number | null;
	height: number | null;
	mature?: boolean;
	unstable__sensitivity?: string[];
};

const WIKIMEDIA = 'https://upload.wikimedia.org/wikipedia/commons/';
const OPENVERSE = 'https://api.openverse.org/v1/images/';

/** Widths Wikimedia makes smaller copies in; it refuses others */
const SMALL = 330;
const LARGE = 1280;

/** `a/ab/Name.png`, with the kinds of file that have copies named alike */
const wikimediaPath = /^[0-9a-f]\/[0-9a-f]{2}\/([^/]+\.(?:png|jpe?g|gif|webp|svg))$/i;

/** Where Wikimedia has a picture, at most `size` wide */
function wikimediaCopy(path: string, name: string, width: number | null, size: number): string {
	const isDrawing = /\.svg$/i.test(name);
	// There are no copies larger than the picture itself, other than of a drawing
	if (!isDrawing && (width ?? 0) <= size) return WIKIMEDIA + path;
	return `${WIKIMEDIA}thumb/${path}/${size}px-${name}${isDrawing ? '.png' : ''}`;
}

/** A picture as it is offered here, or `undefined` for one that can't be */
export function foundPicture(picture: OpenversePicture): FoundPicture | undefined {
	if (picture.mature || picture.unstable__sensitivity?.length) return undefined;
	const title = picture.title?.trim() ?? '';
	const { width, height } = picture;
	const shape = width && height ? width / height : 1.5;
	// Wikimedia doesn't let Openverse make copies of its pictures, but has its own
	if (picture.url.startsWith('https://upload.wikimedia.org/')) {
		const path = picture.url.slice(WIKIMEDIA.length).split('?')[0];
		const name = wikimediaPath.exec(path)?.[1];
		if (!picture.url.startsWith(WIKIMEDIA) || !name) return undefined;
		return {
			title,
			shape,
			small: wikimediaCopy(path, name, picture.width, SMALL),
			large: wikimediaCopy(path, name, picture.width, LARGE)
		};
	}
	const small = `${OPENVERSE}${picture.id}/thumb/`;
	return { title, shape, small, large: `${small}?full_size=true` };
}
