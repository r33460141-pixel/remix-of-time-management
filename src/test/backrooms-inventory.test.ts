import { describe, expect, it } from "vitest";
import { AMMO_PACK, DESK_TOP, createSession, interact, visibleProp, dropPose, reload, stepReload, shoot, applySnapshot, snapshot, applyClaim, claim } from "@/backrooms/rules";

describe("Backrooms physical inventory", () => {
  it("rests ordinary keys on desks and the parkour key on its platform", () => {
    const s = createSession();
    for (const p of s.props.filter(p => p.kind === "objective" && p.id !== "item-1")) {
      expect(p.y).toBe(DESK_TOP + .045);
      expect(s.desks.some(d => d.x === p.x && d.z === p.z)).toBe(true);
    }
    const raised = s.props.find(p => p.id === "item-1");
    expect(raised?.y).toBe(2.045);
    expect(raised?.x).toBe(59.5);
    expect(raised?.z).toBe(17.5);
  });
  it("drops loot out of opened barrels rather than putting it straight into inventory", () => {
    const s = createSession(1, 2), barrel = s.barrels[0], drop = s.props.find(p => p.id === "drop-0");
    if (!drop) throw new Error("Missing loot");
    expect(visibleProp(s, drop)).toBe(false);
    s.body.x = barrel.x; s.body.z = barrel.z; interact(s);
    expect(visibleProp(s, drop)).toBe(true);
    expect(s.inv.gun).toBe(false);
    expect(dropPose(s, drop).y).toBe(1.2);
    s.elapsed += 1;
    expect(dropPose(s, drop).y).toBe(.12);
    s.body.x = drop.x; s.body.z = drop.z; interact(s);
    expect(s.inv.gun).toBe(true);
    expect(visibleProp(s, drop)).toBe(false);
  });
  it("rests later-level objectives on desk tops without intersecting the surface", () => {
    const s = createSession(1);
    for (const p of s.props.filter(p => p.kind === "objective")) {
      expect(p.y - .325).toBe(DESK_TOP);
      expect(s.desks.some(d => d.x === p.x && d.z === p.z)).toBe(true);
    }
  });
  it("each ammo pickup supplies exactly ten reserve rounds and cannot be collected twice", () => {
    expect(AMMO_PACK).toBe(10);
    const s = createSession(1, 0), b = s.barrels[0]; s.body.x = b.x; s.body.z = b.z;
    interact(s); interact(s);
    expect(s.inv.ammo).toBe(10);
    interact(s); expect(s.inv.ammo).toBe(10);
  });
  it("reloading transfers reserve ammo into the magazine only when it finishes", () => {
    const s = createSession(); s.inv.gun = true; s.inv.ammo = 20;
    expect(reload(s)).toBe(true);
    expect(shoot(s, 0, 0).fired).toBe(false);
    stepReload(s, 1); expect(s.inv.loaded).toBe(0);
    stepReload(s, 2); expect(s.inv.loaded).toBe(10); expect(s.inv.ammo).toBe(10);
    expect(reload(s)).toBe(false);
    shoot(s, 0, 0); expect(s.inv.loaded).toBe(9);
    reload(s); stepReload(s, 3); expect(s.inv.loaded).toBe(10); expect(s.inv.ammo).toBe(9);
  });
  it("shares barrel visibility and collected drops across room snapshots and claims", () => {
    const host = createSession(1, 2), guest = createSession(1, 2);
    const b = host.barrels[0]; host.body.x = b.x; host.body.z = b.z; interact(host);
    applySnapshot(guest, snapshot(host));
    const p = guest.props.find(p => p.id === "drop-0"); if (!p) throw new Error("Missing loot");
    expect(visibleProp(guest, p)).toBe(true);
    guest.body.x = p.x; guest.body.z = p.z; interact(guest); applyClaim(host, claim(guest));
    expect(host.collected).toContain("drop-0");
  });
});
