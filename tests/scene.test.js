import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventListeners } from 'node:events';
import { Tetromino } from '../src/utils/gameEngine.js';
import { createGesture } from '../src/utils/inputControls.js';
import { registerHooks } from 'node:module';

// Load the real Scene and lifecycle events without the DOM-dependent Phaser renderer.
// Phaser 4 exports its browser bundle and package.json; resolve test-only source
// files relative to that manifest so production imports use the public entry.
const phaserManifest = import.meta.resolve('phaser/package.json');
const { default: Emitter } = await import(new URL('src/events/EventEmitter.js', phaserManifest).href);
const sceneUrl = new URL('src/scene/Scene.js', phaserManifest).href;
const eventsUrl = new URL('src/scene/events/index.js', phaserManifest).href;
const nodePhaser = `import Scene from '${sceneUrl}'; import Events from '${eventsUrl}'; export default { Scene, Scenes: { Events } };`;
const hook = registerHooks({
    resolve(specifier, context, next) {
        if (specifier !== 'phaser') return next(specifier, context);
        return { url: 'data:text/javascript,' + encodeURIComponent(nodePhaser), shortCircuit: true };
    }
});
const { default: TetrisScene, TetrisRenderer } = await import('../src/utils/gameClassesFull.js');
hook.deregister();

function setup(t, muted = true, hash = '') {
    globalThis.window = new EventTarget();
    window.location = { hash };
    globalThis.document = new EventTarget();
    const media = [];
    globalThis.Audio = class {
        constructor() { this.paused = true; media.push(this); }
        play() { this.paused = false; return new Promise(() => {}); }
        pause() { this.paused = true; }
        removeAttribute(name) { delete this[name]; }
        load() {}
    };
    t.after(() => {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.Audio;
    });
    t.mock.method(TetrisRenderer.prototype, 'update', () => {});
    const scene = new TetrisScene();
    scene.soundEnabled = !muted;
    scene.events = new Emitter();
    scene.game = { events: new Emitter() };
    scene.tweens = { pauseAll() {}, resumeAll() {} };
    scene.showOverlay = () => [];
    scene.create();
    return { scene, media };
}

function key(type, code, repeat = false) {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat });
    window.dispatchEvent(event);
    return event;
}

test('pause and game over release browser scroll keys, but P can still resume', t => {
    const { scene } = setup(t);
    const piece = scene.gameState.currentBlock;
    assert.ok(key('keydown', 'ArrowDown').defaultPrevented);
    assert.equal(piece.y, 1);
    assert.ok(key('keydown', 'KeyP').defaultPrevented);
    assert.ok(scene.gameState.isPaused);
    for (const code of ['ArrowUp', 'ArrowDown', 'Space']) {
        assert.equal(key('keydown', code).defaultPrevented, false, code);
    }
    assert.equal(scene.gameState.currentBlock, piece);
    assert.ok(key('keydown', 'KeyP').defaultPrevented);
    scene.update(0, 32);
    assert.equal(piece.y, 1);
    assert.ok(key('keydown', 'ArrowDown').defaultPrevented);
    assert.equal(piece.y, 2);
    scene.gameOver();
    for (const code of ['ArrowDown', 'Space', 'KeyP']) {
        assert.equal(key('keydown', code).defaultPrevented, false, code);
    }
});

test('a down-arrow tap between frames moves one cell, with repeats only while held', t => {
    const { scene } = setup(t);
    const piece = scene.gameState.currentBlock;
    key('keydown', 'ArrowDown');
    key('keyup', 'ArrowDown');
    assert.equal(piece.y, 1);
    scene.update(0, 16);
    assert.equal(piece.y, 1);
    key('keydown', 'ArrowDown');
    key('keydown', 'ArrowDown', true);
    assert.equal(piece.y, 2);
    scene.update(0, 29);
    assert.equal(piece.y, 2);
    scene.update(0, 1);
    assert.equal(piece.y, 3);
    key('keyup', 'ArrowDown');
});

for (const control of ['key', 'swipe']) {
    test(control + ' soft drop just before a gravity tick still moves exactly one cell', t => {
        const { scene } = setup(t);
        const piece = scene.gameState.currentBlock;
        scene.update(799, 799);
        if (control === 'key') {
            key('keydown', 'ArrowDown');
            key('keyup', 'ArrowDown');
        } else {
            scene.executeAction('softDrop');
        }
        assert.equal(piece.y, 1);
        scene.update(800, 1);
        assert.equal(piece.y, 1);
        scene.update(1598, 798);
        assert.equal(piece.y, 1);
        scene.update(1599, 1);
        assert.equal(piece.y, 2);
    });
}

for (const held of [true, false]) {
    test('Down pressed during a line clear only repeats if still held at spawn: ' + held, t => {
        const { scene } = setup(t);
        window.matchMedia = () => ({ matches: true });
        const state = scene.gameState;
        state.currentBlock = new Tetromino('I');
        Object.assign(state.currentBlock, { rotation: 1, x: 2, y: 16 });
        state.board.grid[19].fill(1);
        state.board.grid[19][4] = 0;
        const next = state.nextBlock;
        scene.executeAction('hardDrop');
        key('keydown', 'ArrowDown');
        if (!held) key('keyup', 'ArrowDown');
        scene.update(299, 299);
        assert.equal(state.currentBlock, null);
        assert.equal(state.clearTimer, 1);
        scene.update(300, 1);
        assert.equal(state.currentBlock, next);
        assert.equal(state.score, 40);
        scene.update(329, 29);
        assert.equal(next.y, 0);
        scene.update(330, 1);
        assert.equal(next.y, held ? 1 : 0);
        key('keyup', 'ArrowDown');
        scene.update(360, 30);
        assert.equal(next.y, held ? 1 : 0);
    });
}

test('restart and final destruction release native handlers and pending media', t => {
    const { scene, media } = setup(t, false);
    const checkListeners = expected => {
        for (const event of ['keydown', 'keyup', 'blur', 'storage', 'hashchange']) {
            assert.equal(getEventListeners(window, event).length, expected, event);
        }
        assert.equal(getEventListeners(document, 'visibilitychange').length, expected);
        assert.equal(scene.events.listenerCount('destroy'), expected);
        assert.equal(scene.events.listenerCount('shutdown'), expected);
    };
    checkListeners(1);
    assert.equal(media.length, 1);
    assert.ok(scene.gameState.canAct());
    for (const event of ['shutdown', 'destroy']) {
        scene.events.emit(event);
        checkListeners(0);
        assert.ok(media.every(track => track.paused && !track.src));
        if (event === 'shutdown') {
            scene.create();
            checkListeners(1);
            assert.equal(media.filter(track => !track.paused).length, 1);
        }
    }
});

test('holding Down preserves the repeat cadence across uneven frames and stops on release', t => {
    const { scene } = setup(t);
    const piece = scene.gameState.currentBlock;
    key('keydown', 'ArrowDown');
    for (const delta of [25, 25, 40]) scene.update(0, delta);
    assert.equal(piece.y, 4);
    key('keyup', 'ArrowDown');
    scene.update(0, 90);
    assert.equal(piece.y, 4);
});

for (const code of ['KeyC', 'Space']) {
    test(code + ' while holding Down gives the replacement piece a full repeat interval', t => {
        const { scene } = setup(t);
        const next = scene.gameState.nextBlock;
        key('keydown', 'ArrowDown');
        scene.update(29, 29);
        key('keydown', code);
        assert.equal(scene.gameState.currentBlock, next);
        scene.update(30, 1);
        assert.equal(next.y, 0);
        scene.update(58, 28);
        if (code === 'KeyC') key('keydown', 'KeyC'); // A rejected hold must not reset the timer.
        scene.update(59, 1);
        assert.equal(next.y, 1);
    });
}

for (const direction of [-1, 1]) {
    test('dragging past a wall and back only reverses successful moves: ' + direction, t => {
        const { scene } = setup(t);
        const piece = scene.gameState.currentBlock = new Tetromino('O');
        const start = piece.x = direction < 0 ? 1 : 7;
        const gesture = createGesture(action => scene.executeAction(action));
        gesture.start(1, 150, 100, 0);
        gesture.move(1, 150 + 80 * direction, 100);
        assert.equal(piece.x, start + direction);
        gesture.end(1, 150, 200, 100);
        assert.equal(piece.x, start);
        assert.equal(scene.gameState.currentBlock, piece);
    });
}

test('blocked movement and repeated hold leave the renderer and HUD untouched', t => {
    const { scene } = setup(t);
    scene.executeAction('hold');
    const piece = scene.gameState.currentBlock = new Tetromino('O');
    piece.x = 0;
    const before = scene.renderer.update.mock.callCount();
    const hud = t.mock.method(scene, 'updateHUD');
    for (let i = 0; i < 15; i++) key('keydown', 'ArrowLeft', true);
    scene.executeAction('hold');
    assert.equal(scene.renderer.update.mock.callCount(), before);
    assert.equal(hud.mock.callCount(), 0);
    // A hard drop at rest travels zero cells but still locks the piece.
    piece.y = 18;
    scene.executeAction('hardDrop');
    assert.notEqual(scene.gameState.currentBlock, piece);
    assert.equal(scene.renderer.update.mock.callCount(), before + 1);
    assert.equal(hud.mock.callCount(), 1);
});

test('invalid frame times cannot stall or instantly drop a held Down input', t => {
    const { scene } = setup(t);
    const piece = scene.gameState.currentBlock;
    key('keydown', 'ArrowDown');
    for (const elapsed of [NaN, Infinity, -1]) scene.update(0, elapsed);
    assert.equal(scene.softDropTimer, 30);
    scene.update(0, 30);
    assert.equal(piece.y, 2);
});

for (const frames of [[30, 299], [45, 284], [329]]) {
    test('holding Down only counts time after the lock toward the clear delay: ' + frames.join('+'), t => {
        const { scene } = setup(t);
        window.matchMedia = () => ({ matches: true });
        const state = scene.gameState;
        state.currentBlock = new Tetromino('I');
        Object.assign(state.currentBlock, { rotation: 1, x: 2, y: 15 });
        state.board.grid[19].fill(1);
        state.board.grid[19][4] = 0;
        key('keydown', 'ArrowDown');
        for (const elapsed of frames) scene.update(0, elapsed);
        assert.equal(state.lines, 0);
        assert.equal(state.clearTimer, 1);
        scene.update(0, 1);
        assert.equal(state.lines, 1);
        assert.equal(state.score, 40);
        assert.equal(state.currentBlock.y, 0);
    });
}

test('idle frames skip scene and HUD refreshes until a visible change', t => {
    const { scene } = setup(t);
    const initial = scene.renderer.update.mock.callCount();
    const hud = t.mock.method(scene, 'updateHUD');
    for (let i = 0; i < 79; i++) scene.update(i * 10, 10);
    assert.equal(scene.renderer.update.mock.callCount(), initial);
    assert.equal(hud.mock.callCount(), 0);
    scene.update(800, 10);
    assert.equal(scene.gameState.currentBlock.y, 1);
    assert.equal(scene.renderer.update.mock.callCount(), initial + 1);
    key('keydown', 'ArrowDown');
    scene.update(829, 29);
    assert.equal(scene.renderer.update.mock.callCount(), initial + 2);
    scene.update(830, 1);
    assert.equal(scene.renderer.update.mock.callCount(), initial + 3);
});

test('the play guide pauses on deep links and history navigation without blocking a new game', t => {
    const { scene } = setup(t, false, '#play-guide');
    assert.ok(scene.gameState.isPaused);
    scene.update(0, 900);
    assert.equal(scene.gameState.currentBlock.y, 0);
    scene.events.emit('shutdown');
    scene.create();
    assert.ok(scene.gameState.canAct());
    window.location.hash = '#play-guide';
    window.dispatchEvent(new Event('hashchange'));
    assert.ok(scene.gameState.isPaused);
    window.location.hash = '#play';
    window.dispatchEvent(new Event('hashchange'));
    assert.ok(scene.gameState.isPaused);
    scene.executeAction('pause');
    assert.ok(scene.gameState.canAct());
});

test('a muted start, pause, and game over never start background sound', t => {
    const { scene, media } = setup(t);
    assert.ok(scene.gameState.canAct());
    scene.executeAction('hardDrop');
    assert.equal(media.length, 0);
    scene.toggleAudio();
    const music = media[0];
    assert.equal(music.paused, false);
    scene.setPaused(true);
    assert.ok(music.paused);
    scene.toggleAudio();
    scene.toggleAudio();
    assert.ok(music.paused);
    scene.setPaused(false);
    assert.equal(music.paused, false);
    scene.gameOver();
    assert.ok(music.paused);
    scene.toggleAudio();
    assert.ok(media.every(track => track.paused));
    scene.toggleAudio();
    assert.ok(music.paused);
});

test('autoplay denial can recover on the next gameplay input', async t => {
    const { scene, media } = setup(t);
    const play = t.mock.method(Audio.prototype, 'play', () => Promise.reject(new Error('autoplay blocked')), { times: 1 });
    scene.toggleAudio();
    await Promise.resolve();
    assert.ok(media[0].paused);
    assert.equal(play.mock.callCount(), 1);
    key('keydown', 'ArrowRight');
    assert.equal(media[0].paused, false);
});

test('next and hold previews keep their own drawings and reuse them until the piece changes', () => {
    const labels = [];
    const displays = [];
    const add = {
        graphics() {
            const graphics = {
                cells: [], redraws: 0, destroyed: false,
                clear() { this.cells = []; this.redraws++; },
                fillStyle() {}, lineStyle() {}, strokeRoundedRect() {},
                fillRoundedRect(x, y, w, h) { if (w === 20 && h === 20) this.cells.push([x, y]); },
                destroy() { this.destroyed = true; },
            };
            displays.push(graphics);
            return graphics;
        },
        text(x, y, text) {
            const label = { x, y, text, setOrigin() { return this; }, destroy() { this.destroyed = true; } };
            labels.push(label);
            return label;
        },
    };
    const renderer = new TetrisRenderer({ add }, {});
    const { nextPreview, holdPreview } = renderer;
    const bar = { type: 'I', color: 1, getShape: () => [[0,0,0,0], [1,1,1,1]] };
    const square = { type: 'O', color: 2, getShape: () => [[1,1], [1,1]] };
    renderer.drawPreview(holdPreview, null, 75, '홀드');
    assert.equal(displays.length, 0);
    renderer.drawPreview(nextPreview, bar, 615, '다음');
    assert.deepEqual(displays[0].cells, [[621,191], [643,191], [665,191], [687,191]]);
    renderer.drawPreview(nextPreview, bar, 615, '다음');
    assert.equal(displays[0].redraws, 1);

    renderer.drawPreview(holdPreview, bar, 75, '홀드');
    renderer.drawPreview(nextPreview, square, 615, '다음');
    assert.equal(displays.length, 2);
    assert.deepEqual(labels.map(label => label.text), ['다음', '홀드']);
    assert.deepEqual(displays[0].cells, [[643,180], [665,180], [643,202], [665,202]]);
    assert.equal(displays[1].redraws, 1);

    renderer.drawPreview(holdPreview, null, 75, '홀드');
    assert.ok(displays[1].destroyed && labels[1].destroyed);
    assert.equal(displays[0].destroyed, false);
});


test('settled, moving and ghost cells reuse their own layers with no stale cells', () => {
    const layers = [];
    const add = { graphics() {
        const layer = {
            cells: [], outlines: [], clears: 0,
            setDepth(depth) { this.depth = depth; return this; },
            clear() { this.cells = []; this.outlines = []; this.clears++; },
            fillStyle() {}, lineStyle() {}, fillRect() {},
            fillRoundedRect(x, y) { this.cells.push([x, y]); },
            strokeRoundedRect(x, y) { this.outlines.push([x, y]); },
        };
        layers.push(layer);
        return layer;
    } };
    const board = { width: 2, height: 2, version: 0, grid: [[0, 42], [42, 42]], getGhostY: () => 7 };
    const block = new Tetromino('O');
    block.x = 0;
    block.y = 1;
    const state = { board, currentBlock: block };
    const renderer = new TetrisRenderer({ add }, state);
    renderer.boardBackgroundDrawn = true;
    const draw = () => { renderer.drawBoard(); renderer.drawGhostBlock(); renderer.drawCurrentBlock(); };
    draw();
    const [settled, ghost, current] = layers;
    assert.equal(layers.length, 3);
    assert.ok(ghost.depth < current.depth);
    assert.deepEqual(settled.cells, [[261, 121], [226, 156], [261, 156]]);
    assert.deepEqual(current.cells, [[226, 156], [261, 156], [226, 191], [261, 191]]);
    assert.equal(ghost.outlines.length, 4);
    const initialClears = layers.map(layer => layer.clears);
    draw();
    assert.deepEqual(layers.map(layer => layer.clears), initialClears);

    board.grid[1].fill(0);
    board.version++;
    block.x = 1;
    block.y = 7;
    draw();
    assert.deepEqual(settled.cells, [[261, 121]]);
    assert.deepEqual(ghost.outlines, []);
    assert.equal(current.cells.length, 4);
    assert.deepEqual(current.cells[0], [261, 366]);

    state.currentBlock = null;
    draw();
    assert.deepEqual(current.cells, []);
    state.currentBlock = block;
    block.y = 0;
    draw();
    assert.equal(ghost.outlines.length, 4);
    assert.equal(current.cells.length, 4);
    assert.equal(layers.length, 3);
});

test('vertical movement reuses the ghost until landing and a replacement recomputes it', t => {
    const { scene } = setup(t);
    const state = scene.gameState;
    const layer = {
        clears: 0, outlines: 0,
        clear() { this.clears++; this.outlines = 0; },
        setDepth() { return this; }, lineStyle() {}, strokeRoundedRect() { this.outlines++; }
    };
    scene.add = { graphics: () => layer };
    const ghost = t.mock.method(state.board, 'getGhostY');
    state.currentBlock = new Tetromino('O');
    scene.renderer.drawGhostBlock();
    for (let i = 0; i < 17; i++) {
        state.softDrop();
        scene.renderer.drawGhostBlock();
    }
    assert.equal(ghost.mock.callCount(), 1);
    assert.equal(layer.outlines, 4);
    assert.equal(layer.clears, 0);
    state.softDrop();
    scene.renderer.drawGhostBlock();
    assert.equal(layer.outlines, 0);
    assert.equal(layer.clears, 1);
    state.holdBlock = new Tetromino('O');
    state.hold();
    scene.renderer.drawGhostBlock();
    assert.equal(ghost.mock.callCount(), 2);
    assert.equal(layer.outlines, 4);
    state.moveBlock(1, 0);
    scene.renderer.drawGhostBlock();
    state.board.version++;
    scene.renderer.drawGhostBlock();
    assert.equal(ghost.mock.callCount(), 4);
});

test('reduced motion clears completed rows and awards points without creating animated effects', t => {
    const { scene } = setup(t);
    window.matchMedia = query => ({ matches: query === '(prefers-reduced-motion: reduce)' });
    const state = scene.gameState;
    state.currentBlock = new Tetromino('I');
    Object.assign(state.currentBlock, { rotation: 1, x: 2, y: 16 });
    state.board.grid[19].fill(1);
    state.board.grid[19][4] = 0;

    scene.executeAction('hardDrop');
    assert.ok(state.isLocking);
    assert.deepEqual(scene.renderer.clearingLines, []);
    scene.update(0, 299);
    assert.equal(state.lines, 0);
    scene.update(0, 1);
    assert.equal(state.lines, 1);
    assert.equal(state.score, 40);
    assert.ok(state.canAct());
});
