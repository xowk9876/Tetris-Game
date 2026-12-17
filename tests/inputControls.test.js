import test from 'node:test';
import assert from 'node:assert/strict';
import { createGesture, createRepeater } from '../src/utils/inputControls.js';
for (const [label,x,y,time,expected] of [['tap',2,3,80,'rotate'],['up',0,-80,200,'hold'],['flick down',0,100,100,'hardDrop'],['slow down',0,80,500,'softDrop']]) {
 test(label,()=>{const out=[],g=createGesture(a=>out.push(a));g.start(1,0,0,0);g.end(1,x,y,time);assert.deepEqual(out,[expected]);});
}
test('cancelled gesture never drops or rotates',()=>{const out=[],g=createGesture(a=>out.push(a));g.start(1,0,0,0);g.cancel();g.end(1,0,100,50);assert.deepEqual(out,[]);});
test('a drag that returns to its start is not a tap; the next small tap still rotates', () => {
  const actions = [];
  const gesture = createGesture(action => actions.push(action));
  for (const [x, y] of [[0, 70], [0, -70], [20, 0]]) {
    gesture.start(1, 0, 0, 0);
    gesture.move(1, x, y);
    gesture.end(1, 0, 1, 180);
  }
  assert.deepEqual(actions, []);
  gesture.start(2, 0, 0, 200);
  gesture.move(2, 3, 4);
  gesture.end(2, 1, 0, 240);
  assert.deepEqual(actions, ['rotate']);
});
test('second pointer cannot steal or finish a gesture',()=>{const out=[],g=createGesture(a=>out.push(a));g.start(1,0,0,0);g.start(2,0,0,0);g.end(2,0,100,50);assert.deepEqual(out,[]);g.end(1,0,0,100);assert.deepEqual(out,['rotate']);});
test('releasing another pointer capture does not cancel an active swipe', () => {
  const actions = [];
  const gesture = createGesture(action => actions.push(action));
  gesture.start(11, 100, 100, 0);
  gesture.cancel(12);
  gesture.end(11, 160, 100, 100);
  assert.deepEqual(actions, ['right', 'right']);
  gesture.start(13, 100, 100, 120);
  gesture.cancel(13);
  gesture.end(13, 100, 180, 160);
  assert.deepEqual(actions, ['right', 'right']);
});
test('horizontal swipe accumulates cells and never becomes a drop',()=>{const out=[],g=createGesture(a=>out.push(a));g.start(1,0,0,0);g.move(1,55,0);g.end(1,55,150,100);assert.deepEqual(out,['right','right']);});
test('a horizontal swipe back to the starting point undoes each step without rotating', () => {
  for (const direction of [-1, 1]) {
    const actions = [];
    const gesture = createGesture(action => actions.push(action));
    gesture.start(1, 100, 100, 0);
    gesture.move(1, 100 + direction * 55, 100);
    gesture.end(1, 100, 103, 125);
    const [out, back] = direction === 1 ? ['right', 'left'] : ['left', 'right'];
    assert.deepEqual(actions, [out, out, back, back]);
  }
});
test('the first horizontal move uses the original touch position after diagonal movement', () => {
  const actions = [];
  const gesture = createGesture(action => actions.push(action));
  gesture.start(1, 0, 0, 0);
  gesture.move(1, 20, 30);
  gesture.end(1, 55, 30, 150);
  assert.deepEqual(actions, ['right', 'right']);
});
test('a horizontal swipe consumes the release position exactly once on either side', () => {
  for (const direction of [-1, 1]) {
    const expected = Array(2).fill(direction === 1 ? 'right' : 'left');
    for (const intermediate of [[], [16], [28], [28, 58]]) {
      const actions = [];
      const gesture = createGesture(action => actions.push(action));
      gesture.start(1, 100, 100, 0);
      for (const dx of intermediate) gesture.move(1, 100 + direction * dx, 101);
      gesture.end(1, 100 + direction * 58, 102, 65);
      assert.deepEqual(actions, expected);
    }
  }
});
test('repeat stops on release, replacement or cleanup with no orphan timers',()=>{
 const pending=new Map(),out=[];let id=0;
 const timers={setTimeout:fn=>{pending.set(++id,fn);return id;},clearTimeout:n=>pending.delete(n),setInterval:fn=>{pending.set(++id,fn);return id;},clearInterval:n=>pending.delete(n)};
 const repeat=createRepeater(a=>out.push(a),timers);repeat.start('left');assert.deepEqual(out,['left']);repeat.stop();assert.equal(pending.size,0);
 repeat.start('left');const [n,fn]=[...pending][0];pending.delete(n);fn();assert.equal(pending.size,1);
 repeat.start('right');assert.equal(pending.size,1);repeat.stop();repeat.stop();assert.equal(pending.size,0);assert.equal(out.at(-1),'right');
});
