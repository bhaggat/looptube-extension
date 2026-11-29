import { describe, expect, it, vi } from "vitest";
import { LoopEngine } from "../src/content/loopEngine";

function createMockVideo(duration = 120) {
  const video = document.createElement("video");
  let _currentTime = 0;
  let _playbackRate = 1;
  Object.defineProperty(video, "duration", {
    value: duration,
    configurable: true,
  });
  Object.defineProperty(video, "currentTime", {
    get: () => _currentTime,
    set: (v: number) => {
      _currentTime = v;
    },
    configurable: true,
  });
  Object.defineProperty(video, "playbackRate", {
    get: () => _playbackRate,
    set: (v: number) => {
      _playbackRate = v;
    },
    configurable: true,
  });
  Object.defineProperty(video, "paused", { value: false, configurable: true });
  video.play = vi.fn().mockResolvedValue(undefined);
  return video;
}

describe("LoopEngine", () => {
  it("loops an A-B section N times and then stops", async () => {
    vi.useFakeTimers();
    const video = createMockVideo(120);
    const engine = new LoopEngine();
    engine.attach(video);

    engine.start({
      mode: "section",
      startTime: 10,
      endTime: 25,
      infinite: false,
      repeatCount: 2,
      speed: 0.75,
    });

    expect(engine.getConfig().active).toBe(true);
    expect(engine.getCurrentRepeat()).toBe(1);
    expect(video.playbackRate).toBe(0.75);

    // Reach end of first pass
    vi.advanceTimersByTime(500);
    video.currentTime = 25;
    video.dispatchEvent(new Event("timeupdate"));

    expect(engine.getConfig().active).toBe(true);
    expect(engine.getCurrentRepeat()).toBe(2);
    expect(video.currentTime).toBe(10);

    // Reach end of second pass -> should stop
    vi.advanceTimersByTime(500);
    video.currentTime = 25;
    video.dispatchEvent(new Event("timeupdate"));

    expect(engine.getConfig().active).toBe(false);
    expect(video.playbackRate).toBe(1);

    vi.useRealTimers();
  });

  it("loops infinitely when infinite is true", () => {
    vi.useFakeTimers();
    const video = createMockVideo(60);
    const engine = new LoopEngine();
    engine.attach(video);

    engine.start({ mode: "full", infinite: true });

    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(500);
      video.currentTime = 60;
      video.dispatchEvent(new Event("ended"));
      expect(engine.getConfig().active).toBe(true);
      expect(video.currentTime).toBe(0);
    }
    expect(engine.getCurrentRepeat()).toBe(5);
    vi.useRealTimers();
  });

  it("restores pre-loop playbackRate on stop and ignores ad playback", () => {
    vi.useFakeTimers();
    const video = createMockVideo(120);
    video.playbackRate = 1.5;
    let adShowing = false;
    const engine = new LoopEngine({ isAdPlaying: () => adShowing });
    engine.attach(video);

    engine.start({ mode: "section", startTime: 10, endTime: 25, speed: 0.75 });
    expect(video.playbackRate).toBe(0.75);

    // While ad is playing, timeupdate should not trigger loop jumps
    adShowing = true;
    vi.advanceTimersByTime(500);
    video.currentTime = 25;
    video.dispatchEvent(new Event("timeupdate"));
    expect(engine.getCurrentRepeat()).toBe(1);

    adShowing = false;
    engine.stop();
    expect(video.playbackRate).toBe(1.5);
    vi.useRealTimers();
  });

  it("does not snap manual seek outside A-B bounds back to start", () => {
    vi.useFakeTimers();
    const video = createMockVideo(120);
    const engine = new LoopEngine();
    engine.attach(video);

    engine.start({
      mode: "section",
      startTime: 10,
      endTime: 25,
      infinite: false,
      repeatCount: 3,
    });
    expect(engine.getCurrentRepeat()).toBe(1);

    vi.advanceTimersByTime(500);
    video.currentTime = 50; // user seeks past B
    video.dispatchEvent(new Event("seeking"));

    expect(video.currentTime).toBe(50);
    expect(engine.getCurrentRepeat()).toBe(1);

    video.currentTime = 2; // user seeks before A
    video.dispatchEvent(new Event("seeking"));

    expect(video.currentTime).toBe(2);
    expect(engine.getCurrentRepeat()).toBe(1);
    vi.useRealTimers();
  });

  it("does not trigger loop boundary on timeupdate while paused", () => {
    vi.useFakeTimers();
    const video = createMockVideo(120);
    Object.defineProperty(video, "paused", { value: true, configurable: true });
    const engine = new LoopEngine();
    engine.attach(video);

    engine.start({
      mode: "section",
      startTime: 10,
      endTime: 25,
      infinite: false,
      repeatCount: 3,
    });
    vi.advanceTimersByTime(500);
    video.currentTime = 30;
    video.dispatchEvent(new Event("timeupdate"));

    expect(video.currentTime).toBe(30);
    expect(engine.getCurrentRepeat()).toBe(1);
    vi.useRealTimers();
  });

  it("enables native video.loop for infinite full-video loops and restores on stop/deactivate", () => {
    const video = createMockVideo(120);
    video.playbackRate = 1.25;
    video.loop = false;
    const engine = new LoopEngine();
    engine.attach(video);

    engine.start({ mode: "full", infinite: true, speed: 0.75 });
    expect(video.loop).toBe(true);
    expect(video.playbackRate).toBe(0.75);

    // Deactivating via setConfig({ active: false }) must also restore playbackRate & loop
    engine.setConfig({ active: false });
    expect(video.loop).toBe(false);
    expect(video.playbackRate).toBe(1.25);
  });

  it("re-applies speed on ratechange and syncExternalState after ads", () => {
    const video = createMockVideo(120);
    let adShowing = false;
    const engine = new LoopEngine({ isAdPlaying: () => adShowing });
    engine.attach(video);

    engine.start({ mode: "section", startTime: 5, endTime: 20, speed: 0.5 });
    expect(video.playbackRate).toBe(0.5);

    // Simulate YouTube resetting playbackRate to 1 mid-playback
    video.playbackRate = 1;
    video.dispatchEvent(new Event("ratechange"));
    expect(video.playbackRate).toBe(0.5);

    // Simulate ad playback followed by ad end
    adShowing = true;
    engine.syncExternalState();
    expect(video.loop).toBe(false);
    video.playbackRate = 1;

    adShowing = false;
    engine.syncExternalState();
    expect(video.playbackRate).toBe(0.5);
  });

  it("clamps getEffectiveBounds safely when startTime exceeds short video duration", () => {
    const video = createMockVideo(10);
    const engine = new LoopEngine();
    engine.attach(video);

    engine.setConfig(
      { mode: "section", startTime: 30, endTime: 50 },
      { skipBoundsClamp: true },
    );
    const bounds = engine.getEffectiveBounds();
    expect(bounds.start).toBeLessThanOrEqual(10);
    expect(bounds.end).toBeLessThanOrEqual(10);
    expect(bounds.start).toBeLessThan(bounds.end);
  });

  it("loops short 0.5s sections at 2x speed without cooldown blocking", () => {
    vi.useFakeTimers();
    const video = createMockVideo(60);
    const engine = new LoopEngine();
    engine.attach(video);

    engine.start({
      mode: "section",
      startTime: 10,
      endTime: 10.5,
      infinite: false,
      repeatCount: 3,
      speed: 2,
    });

    // 0.5s at 2x speed = 250ms real time (< 350ms)
    vi.advanceTimersByTime(250);
    video.currentTime = 10.5;
    video.dispatchEvent(new Event("timeupdate"));
    expect(engine.getCurrentRepeat()).toBe(2);

    vi.advanceTimersByTime(250);
    video.currentTime = 10.5;
    video.dispatchEvent(new Event("timeupdate"));
    expect(engine.getCurrentRepeat()).toBe(3);

    vi.useRealTimers();
  });

  it("does not snap manual seek outside bounds when updating repeatCount or speed", () => {
    const video = createMockVideo(120);
    const engine = new LoopEngine();
    engine.attach(video);

    engine.start({ mode: "section", startTime: 10, endTime: 25, repeatCount: 2 });
    video.currentTime = 50; // user manually sought past B
    engine.setConfig({ repeatCount: 4, speed: 1.25 });

    expect(video.currentTime).toBe(50);
    expect(engine.getConfig().repeatCount).toBe(4);
    expect(engine.getConfig().speed).toBe(1.25);
  });
});
