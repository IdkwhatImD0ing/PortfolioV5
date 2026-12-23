import { describe, expect, it } from "vitest";
import { AREAS } from "./areas";
import { OFFER, offerSays, stopTap, tapLine } from "./tap-line";

describe("what the label says a tap does", () => {
  it("names the answer, and how to read instead", () => {
    expect(tapLine("mission-bell", "new", false)).toEqual({ does: "Ring the bell", more: "twice to read" });
    expect(tapLine("mirror-pond", "old", false)?.does).toBe("Touch the water");
  });
  it("says nothing where the first tap opens", () => {
    for (const id of ["project:tft", "hackathon:3", "role:0", "school:1", "skills:2", "fact:0", "resume", null]) expect(tapLine(id, "new", false)).toBeNull();
    expect(tapLine("mission-bell", "new", true)).toBeNull();
    expect(tapLine("mission-bell", "old", false)).toBeNull();
  });
  it("sends a lantern up from the moon and asks a disciple on the second tap", () => {
    expect(tapLine("moon", "new", false)).toEqual({ does: "Send up a lantern", more: "twice to ask a senior disciple" });
    // The first tap opens with reduced motion, and in the old scene: the label's own "Ask a senior disciple" stands.
    expect(tapLine("moon", "new", true)).toBeNull();
    expect(tapLine("moon", "old", false)).toBeNull();
  });
  it("promises no text where there is none", () => {
    expect(tapLine("gate-swords", "new", false)).toEqual({ does: "Wake the swords" });
    expect(tapLine("abode-cranes", "new", false)).toEqual({ does: "Call the cranes" });
    expect(tapLine("summit-cranes", "new", false)).toEqual({ does: "Call the cranes" });
  });
  it("says where a thing of another stop flies the visitor", () => {
    expect(tapLine("fact:0", "new", false, "Cave Abode")).toEqual({ does: "Fly to the Cave Abode" });
    expect(tapLine("mission-bell", "new", false, "Mission Hall")).toEqual({ does: "Ring the bell", more: "twice to fly to the Mission Hall" });
    expect(tapLine("mission-bell", "new", true, "Mission Hall")).toEqual({ does: "Fly to the Mission Hall" });
  });
  it("has a phone's line for every stop", () => {
    for (const { id } of AREAS) expect(stopTap(id), id).toMatch(/^Tap (the|a) /);
    expect(stopTap(null)).toBeNull();
  });
  it("offers a lantern under the open sky", () => {
    expect(offerSays(`${OFFER}LANTERN`)).toBe("Send up a lantern");
    expect(offerSays("mission-bell")).toBeNull();
    expect(offerSays(null)).toBeNull();
  });
});
