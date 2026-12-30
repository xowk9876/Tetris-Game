export function createRepeater(action, timers = globalThis) {
  let delay, interval;
  const stop = () => { timers.clearTimeout(delay); timers.clearInterval(interval); delay = interval = undefined; };
  return {
    start(value) {
      stop(); action(value);
      delay = timers.setTimeout(() => { action(value); interval = timers.setInterval(() => action(value), 33); }, 133);
    },
    stop
  };
}

// A cancelled or unrelated pointer can never complete a gesture.
export function createGesture(action) {
  let active = null;
  function trackMovement(gesture, x, y) {
    const dx = Math.abs(x - gesture.x), dy = Math.abs(y - gesture.y);
    if (dx >= 14 || dy >= 14) gesture.canTap = false;
    // 가로 이동을 시작한 뒤에는 되돌아가는 마지막 구간도 처리한다.
    // 마지막 포인터 이벤트가 아니라 이미 이동한 칸을 기준으로 거리를 잰다.
    if (!gesture.moved && dx <= dy * 0.9) return;
    while (Math.abs(x - gesture.anchorX) >= 26) {
      const direction = Math.sign(x - gesture.anchorX);
      gesture.moved = true;
      // 벽이나 쌓인 블록에 막힌 거리는 반대 방향으로 돌려놓을 필요가 없다.
      if (action(direction > 0 ? 'right' : 'left') === false) break;
      gesture.anchorX += direction * 26;
    }
  }

  return {
    start(id, x, y, time) { if (!active) active = { id, x, y, anchorX: x, time, moved: false, canTap: true }; },
    move(id, x, y) {
      if (!active || active.id !== id) return;
      trackMovement(active, x, y);
    },
    end(id, x, y, time) {
      if (!active || active.id !== id) return;
      const s = active; active = null;
      trackMovement(s, x, y);
      const dx = Math.abs(x - s.x), dy = y - s.y, dt = Math.max(1, time - s.time);
      if (!s.moved && s.canTap && dt < 260) action('rotate');
      else if (!s.moved && Math.abs(dy) > 55 && Math.abs(dy) > dx * 1.2) {
        action(dy < 0 ? 'hold' : dy / dt >= 0.75 ? 'hardDrop' : 'softDrop');
      }
    },
    cancel(id) { if (id === undefined || active?.id === id) active = null; }
  };
}
