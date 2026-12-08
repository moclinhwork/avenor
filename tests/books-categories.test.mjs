import test from 'node:test';
import assert from 'node:assert/strict';
import { catOf, guessCat, norm } from '../src/modules/books/categories.js';
import { initial } from '../src/modules/books/data.js';

test('bỏ dấu tiếng Việt', () => {
  assert.equal(norm('Đắc Nhân Tâm!'), 'dac nhan tam');
});

test('đoán thể loại cho sách mẫu', () => {
  const got = Object.fromEntries(initial.books.map((b) => [b.title, catOf(b)]));
  assert.deepEqual(got, {
    'Atomic Habits': 'phat-trien', 'Deep Work': 'phat-trien', 'Nhà Giả Kim': 'van-hoc', Sapiens: 'lich-su',
    'Tư duy nhanh và chậm': 'tam-ly', 'The Power of Habit': 'phat-trien', 'Klara and the Sun': 'van-hoc',
    'Project Hail Mary': 'vien-tuong', 'The Midnight Library': 'van-hoc', 'Đắc Nhân Tâm': 'phat-trien',
    Dune: 'vien-tuong', 'Tomorrow, and Tomorrow': 'van-hoc', 'Muôn Kiếp Nhân Sinh': 'triet-hoc', Meditations: 'triet-hoc',
  });
});

test('các thể loại phổ biến', () => {
  assert.equal(guessCat('AI 2041', 'Kai-Fu Lee'), 'ai');
  assert.equal(guessCat('Trí tuệ nhân tạo cho người mới', ''), 'ai');
  assert.equal(guessCat('Ai lấy miếng pho mát của tôi', 'Spencer Johnson'), 'other');
  assert.equal(guessCat('Clean Code', 'Robert C. Martin'), 'cntt');
  assert.equal(guessCat('Marketing 4.0', 'Philip Kotler'), 'marketing');
  assert.equal(guessCat('Cha giàu cha nghèo', 'Robert Kiyosaki'), 'kinh-te');
  assert.equal(guessCat('Zero to One', 'Peter Thiel'), 'kinh-doanh');
  assert.equal(guessCat('Why We Sleep', 'Matthew Walker'), 'suc-khoe');
});

test('danh mục tự thêm và sách cùng tác giả', () => {
  const custom = [{ id: 'c1', label: 'Nấu ăn' }];
  assert.equal(guessCat('Sách nấu ăn gia đình', '', { custom }), 'c1');
  const books = [{ title: 'X', author: 'Tác Giả A', cat: 'c1' }];
  assert.equal(guessCat('Một cuốn khác', 'Tác giả A', { custom, books }), 'c1');
  assert.equal(catOf({ title: 'Dune', author: '', cat: 'c-deleted' }, custom), 'vien-tuong');
});
