import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTE, routeShare, routePoint } from '../src/logic/weightRoute.js';

test('routeShare: start at the highest weight, finish at the goal, clamp both ways', () => {
  assert.equal(routeShare(200, 200, 170), 0);
  assert.equal(routeShare(185, 200, 170), 0.5);
  assert.equal(routeShare(170, 200, 170), 1);
  assert.equal(routeShare(160, 200, 170), 1);
  assert.equal(routeShare(205, 200, 170), 0);
  assert.equal(routeShare(150, 150, 170), 1, 'never above the goal: already there');
});

test('routePoint: ends on the first and last points, midpoint lies on the path', () => {
  assert.deepEqual(routePoint(0), { x: ROUTE[0][0], y: ROUTE[0][1] });
  assert.deepEqual(routePoint(1), { x: ROUTE[3][0], y: ROUTE[3][1] });
  const m = routePoint(0.5);
  assert.ok(m.y < ROUTE[0][1] && m.y > ROUTE[3][1], 'between base and summit');
  assert.deepEqual(routePoint(-3), routePoint(0));
  assert.deepEqual(routePoint(9), routePoint(1));
});
