/// <reference types="jest" />
jest.mock('../src/auth', () => ({}));

import { sortPhotos, type Photo } from '../src/graph';

const photo = (id: string, sortDate: string): Photo => ({
  id,
  name: id,
  size: 0,
  parentId: 'p',
  sortDate,
  isVideo: false,
});

const list = [photo('new', '2024-05-01T10:00:00Z'), photo('none', ''), photo('old', '2019-01-01T00:00:00Z')];

test('oldest first, undated last', () => {
  expect(sortPhotos(list, 'oldest').map((p) => p.id)).toEqual(['old', 'new', 'none']);
});

test('newest first, undated still last', () => {
  expect(sortPhotos(list, 'newest').map((p) => p.id)).toEqual(['new', 'old', 'none']);
});

test('does not change the list it was given', () => {
  sortPhotos(list, 'oldest');
  expect(list.map((p) => p.id)).toEqual(['new', 'none', 'old']);
});
