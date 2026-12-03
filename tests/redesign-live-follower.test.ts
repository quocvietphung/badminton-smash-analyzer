import test from "node:test";
import assert from "node:assert/strict";
import { followerAction } from "../src/lib/redesign/live/follower.ts";

const fps = 30;
const mid = (f: number) => (f + 0.5) / fps;

test("a paused follower seeks to the middle of the playhead's frame, and only when it shows another frame", () => {
  assert.deepEqual(followerAction({ currentTime: mid(10), paused: true }, { frame: 10, playing: false, fps }), { kind: "none" });
  assert.deepEqual(followerAction({ currentTime: mid(10), paused: true }, { frame: 12, playing: false, fps }), { kind: "seek", time: mid(12) });
  assert.deepEqual(followerAction({ currentTime: mid(10), paused: false }, { frame: 10, playing: false, fps }), { kind: "pause", time: null });
});

test("a playing follower plays along and is corrected only beyond the drift allowance", () => {
  assert.deepEqual(followerAction({ currentTime: mid(10), paused: true }, { frame: 10, playing: true, fps }), { kind: "play", time: null });
  assert.deepEqual(followerAction({ currentTime: mid(10), paused: false }, { frame: 12, playing: true, fps }), { kind: "none" });
  assert.deepEqual(followerAction({ currentTime: mid(10), paused: false }, { frame: 20, playing: true, fps }), { kind: "seek", time: mid(20) });
  assert.deepEqual(followerAction({ currentTime: 0, paused: true }, { frame: 300, playing: true, fps }), { kind: "play", time: mid(300) });
});

test("without a frame rate the follower is left alone", () => {
  assert.deepEqual(followerAction({ currentTime: 3, paused: true }, { frame: 10, playing: true, fps: 0 }), { kind: "none" });
});
