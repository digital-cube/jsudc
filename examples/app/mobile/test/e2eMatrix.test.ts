import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { failedStep, matrixMarkdown, parseJunit, readPlatform } from "../scripts/e2e-matrix.mjs";

const REPORT = `<?xml version='1.0' encoding='UTF-8'?>
<testsuites>
  <testsuite name="Test Suite" tests="4" failures="3">
    <testcase id="smoke" name="smoke" classname="smoke" status="SUCCESS">
      <properties><property name="tags" value="device"/></properties>
    </testcase>
    <testcase id="edit" name="edit" classname="edit" status="ERROR">
      <failure>Assertion is false: &quot;Row was changed by someone else.*&quot; is visible</failure>
    </testcase>
    <testcase id="tasks" name="tasks" classname="tasks" status="ERROR">
      <failure>Unknown error</failure>
    </testcase>
    <testcase id="mailbox-050" name="mailbox-050" classname="mailbox-050" status="ERROR">
      <failure>maestro.android.DeviceServerDiedException: Device server died
	at maestro.android.AndroidDeviceConnection.onGrpcDeath(AndroidDeviceConnection.kt:319)
	at maestro.android.AndroidDeviceConnection.mapTransport(AndroidDeviceConnection.kt:306)</failure>
    </testcase>
  </testsuite>
</testsuites>`;

const EDIT_MESSAGE = 'Assertion is false: "Row was changed by someone else.*" is visible';

const COMMANDS = [
  { command: { launchAppCommand: {} }, metadata: { status: "COMPLETED", sequenceNumber: 0 } },
  {
    command: { runFlowCommand: {} },
    metadata: { status: "FAILED", sequenceNumber: 95, depth: 0, error: { message: EDIT_MESSAGE } },
  },
  {
    command: { assertConditionCommand: {} },
    metadata: {
      status: "FAILED",
      sequenceNumber: 96,
      depth: 1,
      error: { message: EDIT_MESSAGE },
      artifacts: [{ type: "SCREENSHOT", path: "screenshots/step-097.png" }],
    },
  },
];

describe("the e2e matrix", () => {
  it("reads every flow of a Maestro JUnit report, with the failure's message", () => {
    expect(parseJunit(REPORT)).toEqual([
      { name: "smoke", ok: true, failure: null },
      { name: "edit", ok: false, failure: EDIT_MESSAGE },
      { name: "tasks", ok: false, failure: "Unknown error" },
      {
        name: "mailbox-050",
        ok: false,
        failure: "maestro.android.DeviceServerDiedException: Device server died",
      },
    ]);
  });

  it("finds the deepest failed step with the report's message, and its screenshot", () => {
    expect(failedStep(COMMANDS, EDIT_MESSAGE)).toEqual({
      step: 97,
      command: "assertCondition",
      screenshot: "screenshots/step-097.png",
    });
  });

  it("writes a row per flow and a column per platform; a run without a report is not run", () => {
    const out = mkdtempSync(join(tmpdir(), "e2e-matrix-"));
    const ios = join(out, "ios");
    mkdirSync(join(ios, "maestro", "2026-12-02_065219", "edit"), { recursive: true });
    writeFileSync(join(ios, "report.xml"), REPORT);
    writeFileSync(
      join(ios, "maestro", "2026-12-02_065219", "edit", "commands.json"),
      JSON.stringify(COMMANDS),
    );
    const md = matrixMarkdown(
      [
        { name: "iOS", result: readPlatform(ios) },
        { name: "Android", result: readPlatform(join(out, "android"), "the build failed") },
      ],
      ["smoke", "edit", "tasks", "schema"],
      out,
    );
    expect(md).toContain("- **iOS**: 1/4 passed\n");
    expect(md).toContain("- **Android**: not run — the build failed");
    expect(md).toContain("| flow | iOS | Android |");
    expect(md).toContain("| smoke | ✅ | — not run |");
    expect(md).toContain(
      `| edit | ❌ step 97 \`assertCondition\`: ${EDIT_MESSAGE} ([screenshot](ios/maestro/2026-12-02_065219/edit/screenshots/step-097.png)) | — not run |`,
    );
    expect(md).toContain("| tasks | ❌ Unknown error | — not run |");
    expect(md).toContain("| schema | — not reported | — not run |");
  });
});
