import { describe, expect, test } from 'bun:test';
import { foundPicture } from '../src/lib/media/pictureSearch';

const commons = 'https://upload.wikimedia.org/wikipedia/commons/';
const picture = {
	id: 'b3a',
	title: ' Volcano ',
	url: 'https://live.staticflickr.com/1/8.jpg',
	width: 470,
	height: 310
};

describe('pictures that were found', () => {
	test('come by way of Openverse', () => {
		const small = 'https://api.openverse.org/v1/images/b3a/thumb/';
		const large = `${small}?full_size=true`;
		expect(foundPicture(picture)).toEqual({ title: 'Volcano', shape: 470 / 310, small, large });
	});

	test('come from Wikimedia itself, in a size it has', () => {
		const flag = foundPicture({
			...picture,
			url: `${commons}4/4a/Flag_%282024%29.svg`,
			width: 900
		});
		expect(flag?.small).toBe(
			`${commons}thumb/4/4a/Flag_%282024%29.svg/330px-Flag_%282024%29.svg.png`
		);
		expect(flag?.large).toEndWith('/1280px-Flag_%282024%29.svg.png');
		const cell = foundPicture({ ...picture, url: `${commons}3/31/Cell.jpg?utm=a`, width: 1102 });
		expect(cell?.small).toBe(`${commons}thumb/3/31/Cell.jpg/330px-Cell.jpg`);
		expect(cell?.large).toBe(`${commons}3/31/Cell.jpg`);
	});

	test('are left out when they are for adults, or no picture', () => {
		expect(foundPicture({ ...picture, mature: true })).toBeUndefined();
		expect(foundPicture({ ...picture, unstable__sensitivity: ['x'] })).toBeUndefined();
		expect(foundPicture({ ...picture, url: `${commons}3/31/Cell.pdf` })).toBeUndefined();
	});
});
