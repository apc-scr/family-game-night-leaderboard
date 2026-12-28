import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  defaultFullPoints,
  placesNeeded,
  pointsForPlace,
  rankPlayers,
} from "./scoring";

describe("scoring math", () => {
  it("awards 8 down to 1 for eight players in full placement", () => {
    assert.deepEqual(defaultFullPoints(8), [8, 7, 6, 5, 4, 3, 2, 1]);
    assert.equal(pointsForPlace("full", 1, 8, []), 8);
    assert.equal(pointsForPlace("full", 8, 8, []), 1);
  });

  it("awards top 3 and winner-only points", () => {
    assert.equal(pointsForPlace("top3", 1, 8, []), 3);
    assert.equal(pointsForPlace("top3", 3, 8, []), 1);
    assert.equal(pointsForPlace("top3", 4, 8, []), 0);
    assert.equal(pointsForPlace("winner", 1, 8, []), 1);
    assert.equal(pointsForPlace("winner", 2, 8, []), 0);
    assert.equal(placesNeeded("top3", 8, []), 3);
    assert.equal(placesNeeded("winner", 8, []), 1);
    assert.equal(placesNeeded("full", 8, []), 8);
  });

  it("uses custom points by place", () => {
    const custom = [10, 6, 3];
    assert.equal(pointsForPlace("custom", 1, 8, custom), 10);
    assert.equal(pointsForPlace("custom", 2, 8, custom), 6);
    assert.equal(pointsForPlace("custom", 4, 8, custom), 0);
    assert.equal(placesNeeded("custom", 8, custom), 3);
  });
});

describe("ranking and ties", () => {
  it("ranks by points, then wins, and marks true ties", () => {
    const ranked = rankPlayers([
      { id: "a", name: "A", sortOrder: 1, points: 10, wins: 1 },
      { id: "b", name: "B", sortOrder: 2, points: 12, wins: 2 },
      { id: "c", name: "C", sortOrder: 3, points: 10, wins: 1 },
      { id: "d", name: "D", sortOrder: 4, points: 10, wins: 2 },
    ]);
    assert.deepEqual(
      ranked.map((p) => p.id),
      ["b", "d", "a", "c"],
    );
    assert.equal(ranked[0].rank, 1);
    assert.equal(ranked[0].pick, 1);
    assert.equal(ranked[1].rank, 2);
    assert.equal(ranked[2].tied, true);
    assert.equal(ranked[3].tied, true);
    assert.equal(ranked[2].rank, 3);
    assert.equal(ranked[3].rank, 3);
    assert.equal(ranked[2].pick, 3);
    assert.equal(ranked[3].pick, 4);
  });

  it("does not mark a tie when wins break equal points", () => {
    const ranked = rankPlayers([
      { id: "a", name: "A", sortOrder: 1, points: 8, wins: 2 },
      { id: "b", name: "B", sortOrder: 2, points: 8, wins: 1 },
    ]);
    assert.equal(ranked[0].id, "a");
    assert.equal(ranked[0].tied, false);
    assert.equal(ranked[1].tied, false);
  });
});
