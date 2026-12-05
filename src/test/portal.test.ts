import { beforeEach, describe, expect, it, vi } from "vitest";
import { getState, setState, startRound, startNewGame, giveUp, openChest, insertEye, finishRound, guessWord, game, currentElapsed, openModal, answerSign } from "@/game/store";

describe("manual portal progression", () => {
  beforeEach(() => {
    setState({ phase: "intro", round: 1, estimates: [], times: [], reports: [] });
    startRound(300_000);
  });
  it("collects an eye in inventory without filling any socket", () => {
    openChest(0);
    expect(getState().eyes).toBe(1);
    expect(getState().sockets.filter(Boolean)).toHaveLength(0);
  });
  it("requires selecting the eye hotbar slot and consumes exactly one eye", () => {
    openChest(0);
    expect(insertEye(0)).toBe(false);
    setState({ selected: 1 });
    expect(insertEye(0)).toBe(true);
    expect(getState().eyes).toBe(0);
    expect(insertEye(0)).toBe(false);
  });
  it("cannot finish with eyes merely carried or with an unsolved word", () => {
    for (let i = 0; i < 12; i++) openChest(i);
    finishRound(); expect(getState().phase).toBe("playing");
    setState({ selected: 1 });
    for (let i = 0; i < 12; i++) insertEye(i);
    finishRound(); expect(getState().phase).toBe("playing");
    guessWord(game.layout.word);
    finishRound(); expect(getState().phase).toBe("result");
  });
  it("records guesses and applies 30 seconds to a wrong attempt", () => {
    guessWord("ZZZZZZ");
    expect(getState().guesses).toEqual(["ZZZZZZ"]);
    expect(getState().penaltyMs).toBe(30_000);
  });
  it("generates different rooms and a different word in round two", () => {
    const layout = game.layout;
    setState({ round: 2 }); startRound(240_000);
    expect(game.layout).not.toBe(layout);
    expect(game.layout.word).not.toBe(layout.word);
    expect([...game.layout.tiles]).not.toEqual([...layout.tiles]);
    expect(getState().sockets.filter(Boolean)).toHaveLength(0);
  });
  it("uses a different word on a new game", () => {
    const word = game.layout.word;
    setState({ round: 1 }); startRound(300_000);
    expect(game.layout.word).not.toBe(word);
  });
  it("avoids repeating the last saved word from a previous session on round one", () => {
    localStorage.setItem("speedrun:lastWord", "PORTAL");
    setState({ round: 1 }); startRound(300_000);
    expect(game.layout.word).not.toBe("PORTAL");
    expect(localStorage.getItem("speedrun:lastWord")).toBe(game.layout.word);
  });
  it("pauses the timer while menu, sign, or guess modals are open", () => {
    vi.spyOn(Date, "now").mockReturnValue(100_000);
    startRound(300_000);
    vi.mocked(Date.now).mockReturnValue(105_000); openModal({ kind: "menu" });
    expect(currentElapsed(120_000)).toBe(5_000);
    vi.mocked(Date.now).mockReturnValue(120_000); setState({ modal: null });
    expect(currentElapsed(123_000)).toBe(8_000);
    vi.mocked(Date.now).mockReturnValue(123_000); openModal({ kind: "sign", id: 0 });
    expect(currentElapsed(130_000)).toBe(8_000);
    vi.mocked(Date.now).mockReturnValue(130_000); setState({ modal: null });
    vi.mocked(Date.now).mockReturnValue(132_000); openModal({ kind: "guess" });
    expect(currentElapsed(140_000)).toBe(10_000);
    vi.restoreAllMocks();
  });
  it("automatically unlocks the waypoint when all 6 letters are found from signs", () => {
    for (let i = 0; i < 6; i++) {
      const sign = game.layout.signs[i];
      answerSign(sign.id, sign.answer);
    }
    expect(getState().letters.every(Boolean)).toBe(true);
    expect(getState().wordSolved).toBe(true);
  });
  it("give up returns home without recording a completed run", () => {
    giveUp();
    expect(getState().phase).toBe("home");
    expect(getState().times).toEqual([]);
    expect(getState().modal).toBe(null);
  });
  it("new game resets both rounds and previous reports", () => {
    setState({ round: 2, times: [50_000], estimates: [60_000] });
    startNewGame();
    expect(getState().round).toBe(1);
    expect(getState().phase).toBe("intro");
    expect(getState().times).toEqual([]);
    expect(getState().estimates).toEqual([]);
  });
  it("records errors, timings and improvement data after escape", () => {
    vi.spyOn(Date, "now").mockReturnValue(100_000); startRound(300_000);
    openModal({ kind: "sign", id: 0 });
    const sign = game.layout.signs[0];
    answerSign(0, "!");
    vi.mocked(Date.now).mockReturnValue(104_000); answerSign(0, sign.answer);
    guessWord("ZZZZZZ"); guessWord(game.layout.word);
    for (let i = 0; i < 12; i++) openChest(i);
    setState({ selected: 1 }); for (let i = 0; i < 12; i++) insertEye(i);
    finishRound();
    expect(getState().reports[0]?.mathErrors).toBe(1);
    expect(getState().reports[0]?.wordErrors).toBe(1);
    expect(getState().reports[0]?.duration.math).toBe(4_000);
    expect(getState().reports[0]?.chests).toBe(12);
    vi.restoreAllMocks();
  });
  it("reveals an unfound letter slot when solving a duplicate-slot sign from another room", () => {
    const first = game.layout.signs[0];
    answerSign(first.id, first.answer);
    expect(getState().letters[0]).toBe(game.layout.word[0]);
    const otherRoom = game.vox.room(1, 0);
    const dupSlotSign = otherRoom.layout.signs[0]; // also id % 6 === 0
    expect(dupSlotSign.id % 6).toBe(0);
    expect(answerSign(dupSlotSign.id, dupSlotSign.answer)).toBe(true);
    expect(getState().letters[1]).toBe(game.layout.word[1]);
  });
});