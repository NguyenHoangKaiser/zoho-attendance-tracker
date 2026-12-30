import assert from "node:assert/strict";
import test from "node:test";
import { parseLeaveData, parseReportIdentifiers } from "../utils/leave.ts";

test("report identifiers preserve large numeric location IDs", () => {
  const raw = '{"weekDetails":{"eno":"123456789012345678","locationId":987654321012345678}}';
  assert.deepEqual(parseReportIdentifiers(raw), {
    employee: "123456789012345678",
    location: "987654321012345678",
  });
  assert.throws(() => parseReportIdentifiers('{"weekDetails":{"eno":"123"}}'));
});

test("leave data retains only balances and request details, ignoring holidays", () => {
  const result = parseLeaveData(
    {
      status: "success",
      report: [
        {
          leavetypes: [
            { name: "Annual", available: 4, used: 1.5, leavetypeUnit: "Day", displayBalance: true },
            { name: "Hidden", displayBalance: false },
          ],
        },
      ],
      data: [
        { isHoliday: true },
        {
          isLeave: true,
          fromDate: "02-Jan-2026",
          toDate: "02-Jan-2026",
          leavetype: "Annual",
          approvalStatusDisplay: "Approved",
        },
        {
          isLeave: true,
          fromDate: "02-Jan-2027",
          toDate: "03-Jan-2027",
          leavetype: "Annual",
          approvalStatusDisplay: "Approved",
          reason: "private",
        },
      ],
    },
    "2026-12-30",
  );
  assert.deepEqual(result, {
    balances: [{ name: "Annual", available: 4, used: 1.5, unit: "Day" }],
    requests: [{ type: "Annual", from: "2027-01-02", to: "2027-01-03", status: "Approved" }],
  });
  assert.throws(() => parseLeaveData({ status: "success", data: [], report: [] }, "2026-12-30"));
  assert.throws(() =>
    parseLeaveData(
      {
        status: "success",
        data: [{ isLeave: true, fromDate: "31-Feb-2027" }],
        report: [{ leavetypes: [] }],
      },
      "2026-12-30",
    ),
  );
});
