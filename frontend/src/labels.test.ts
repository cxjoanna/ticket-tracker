import { describe, it, expect } from "vitest";
import { stateLabel, typeLabel } from "./types";

describe("label helpers", () => {
  it("renders human-readable state labels", () => {
    expect(stateLabel("ready_for_implementation")).toBe("Ready for Implementation");
    expect(stateLabel("in_progress")).toBe("In Progress");
    expect(stateLabel("done")).toBe("Done");
  });

  it("capitalizes ticket types", () => {
    expect(typeLabel("bug")).toBe("Bug");
    expect(typeLabel("feature")).toBe("Feature");
  });
});
