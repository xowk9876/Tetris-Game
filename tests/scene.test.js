import assert from 'node:assert/strict';
import test from 'node:test';
import { getEventListeners } from 'node:events';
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

function setup(t, muted = true) {
    globalThis.window = new EventTarget();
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
    window.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat }));
}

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

test('restart and final destruction release native handlers and pending media', t => {
    const { scene, media } = setup(t, false);
    const checkListeners = expected => {
        for (const event of ['keydown', 'keyup', 'blur', 'storage']) {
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
