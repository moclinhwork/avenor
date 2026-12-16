// node --test tests/*.test.mjs — IP dùng cho giới hạn đăng nhập sai không giả được bằng X-Forwarded-For.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clientIp } from '../server/client-ip.mjs';

const req = (peer, xff) => ({ socket: { remoteAddress: peer }, headers: xff === undefined ? {} : { 'x-forwarded-for': xff } });

test('behind Caddy: uses the IP Caddy appended, not the one the browser sent', () => {
  assert.equal(clientIp(req('172.18.0.1', '1.2.3.4, 203.0.113.9')), '203.0.113.9');
  assert.equal(clientIp(req('::ffff:127.0.0.1', '203.0.113.9')), '203.0.113.9');
  assert.equal(clientIp(req('::1', 'fake, also-fake, 198.51.100.7')), '198.51.100.7');
});

test('spoofed header with a changing first value still maps to one IP', () => {
  const ips = new Set(['9.9.9.1', '9.9.9.2', '9.9.9.3'].map((f) => clientIp(req('127.0.0.1', `${f}, 203.0.113.9`))));
  assert.deepEqual([...ips], ['203.0.113.9']);
});

test('direct connection: header is ignored', () => {
  assert.equal(clientIp(req('203.0.113.9', '1.2.3.4')), '203.0.113.9');
  assert.equal(clientIp(req('::ffff:198.51.100.7')), '198.51.100.7');
});

test('proxy without header falls back to the connection IP', () => {
  assert.equal(clientIp(req('127.0.0.1')), '127.0.0.1');
});
