/**
 * NutriFollow (SYNTHETIC DEMO) — ClinicalFixture.gs
 * GENERATED from fixtures/synthetic_cases.json by tools/build-fixture.js. Do not edit by hand.
 * Entirely fictional synthetic cases. Not for clinical use.
 */

/** Returns a fresh copy of the bundled synthetic fixture. */
function syntheticFixture_() {
  return {
    "synthetic": true,
    "notice": "SYNTHETIC DEMO DATA - entirely fictional. No real people, wards, record numbers or identity numbers. Not for clinical use.",
    "fixture_version": "syn-fixture-1",
    "anchor_date": "2026-11-29",
    "headers": [
      "Case Code",
      "Synthetic Person Ref",
      "Ward",
      "Risk",
      "Admitted",
      "First Assessment",
      "Expected Discharge",
      "Actual Discharge",
      "Status",
      "Clinician"
    ],
    "snapshots": [
      {
        "label": "Synthetic snapshot A (day 1, 08:00)",
        "rows": [
          {
            "Case Code": "SYN-0001",
            "Synthetic Person Ref": "SYN-P-01",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-26T10:00:00+08:00",
            "First Assessment": "2026-11-27T09:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "exact 24h boundary: qualifies at 2026-11-28 09:00"
          },
          {
            "Case Code": "SYN-0002",
            "Synthetic Person Ref": "SYN-P-02",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-26T11:00:00+08:00",
            "First Assessment": "2026-11-27T09:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "23h59m boundary: 2026-11-28 08:59 does not qualify"
          },
          {
            "Case Code": "SYN-0003",
            "Synthetic Person Ref": "SYN-P-03",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-27T14:00:00+08:00",
            "First Assessment": "",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B",
            "_case": "missing first assessment -> manual review"
          },
          {
            "Case Code": "SYN-0004",
            "Synthetic Person Ref": "SYN-P-04",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-25T09:00:00+08:00",
            "First Assessment": "2026-11-25T15:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B",
            "_case": "duplicate key, identical rows"
          },
          {
            "Case Code": "SYN-0004",
            "Synthetic Person Ref": "SYN-P-04",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-25T09:00:00+08:00",
            "First Assessment": "2026-11-25T15:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B",
            "_case": "duplicate key, identical rows"
          },
          {
            "Case Code": "SYN-0005",
            "Synthetic Person Ref": "SYN-P-05",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-25T12:00:00+08:00",
            "First Assessment": "2026-11-26T10:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B",
            "_case": "duplicate key, conflicting ward -> review queue"
          },
          {
            "Case Code": "SYN-0005",
            "Synthetic Person Ref": "SYN-P-05",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-25T12:00:00+08:00",
            "First Assessment": "2026-11-26T10:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B",
            "_case": "duplicate key, conflicting ward -> review queue"
          },
          {
            "Case Code": "SYN-0006",
            "Synthetic Person Ref": "SYN-P-06",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-23T16:00:00+08:00",
            "First Assessment": "2026-11-24T10:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "transferred ward in snapshot B"
          },
          {
            "Case Code": "SYN-0007",
            "Synthetic Person Ref": "SYN-P-07",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-24T18:00:00+08:00",
            "First Assessment": "2026-11-25T11:00:00+08:00",
            "Expected Discharge": "2026-11-28T15:00:00+08:00",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C",
            "_case": "discharged in snapshot B before any qualifying follow-up"
          },
          {
            "Case Code": "SYN-0008",
            "Synthetic Person Ref": "SYN-P-08",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-25T20:00:00+08:00",
            "First Assessment": "2026-11-26T08:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "disappears in snapshot B -> reconciliation, not discharge"
          },
          {
            "Case Code": "SYN-0009",
            "Synthetic Person Ref": "SYN-P-09",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-20T09:00:00+08:00",
            "First Assessment": "2026-11-20T15:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "2026-11-24T12:00:00+08:00",
            "Status": "Discharged",
            "Clinician": "Clinician B",
            "_case": "discharged; readmitted under new key SYN-0021 in snapshot B"
          },
          {
            "Case Code": "SYN-0010",
            "Synthetic Person Ref": "SYN-P-10",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-18T09:00:00+08:00",
            "First Assessment": "2026-11-18T14:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "2026-11-23T10:00:00+08:00",
            "Status": "Discharged",
            "Clinician": "Clinician C",
            "_case": "discharged; same key re-used for a new admission in snapshot B"
          },
          {
            "Case Code": "SYN-0011",
            "Synthetic Person Ref": "SYN-P-11",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-27T10:00:00+08:00",
            "First Assessment": "not recorded",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C",
            "_case": "invalid first assessment value -> manual review"
          },
          {
            "Case Code": "SYN-0012",
            "Synthetic Person Ref": "SYN-P-12",
            "Ward": "Ward S1",
            "Risk": "Unclear",
            "Admitted": "2026-11-27T12:00:00+08:00",
            "First Assessment": "2026-11-27T16:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "unknown risk value -> never inferred as low"
          },
          {
            "Case Code": "SYN-0013",
            "Synthetic Person Ref": "SYN-P-13",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-27T13:00:00+08:00",
            "First Assessment": "2026-11-27T18:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Pending review",
            "Clinician": "Clinician B",
            "_case": "unknown status value -> missing data"
          },
          {
            "Case Code": "SYN-0014",
            "Synthetic Person Ref": "SYN-P-14",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-26T09:00:00+08:00",
            "First Assessment": "2026-11-27T10:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C",
            "_case": "first assessment corrected in snapshot B -> review"
          },
          {
            "Case Code": "SYN-0015",
            "Synthetic Person Ref": "SYN-P-15",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-24T09:00:00+08:00",
            "First Assessment": "2026-11-24T13:00:00+08:00",
            "Expected Discharge": "2026-11-29T18:00:00+08:00",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "expected discharge within 24h -> pre-discharge review reminder"
          },
          {
            "Case Code": "",
            "Synthetic Person Ref": "SYN-P-16",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-28T07:00:00+08:00",
            "First Assessment": "",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B",
            "_case": "blank case key -> rejected, never matched by row number"
          },
          {
            "Case Code": "SYN-0017",
            "Synthetic Person Ref": "SYN-P-17",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-27T22:00:00+08:00",
            "First Assessment": "2026-11-28T09:30:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "manually set due today"
          },
          {
            "Case Code": "SYN-0018",
            "Synthetic Person Ref": "SYN-P-18",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-25T08:00:00+08:00",
            "First Assessment": "2026-11-26T09:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B",
            "_case": "manually set due date in the past -> overdue"
          },
          {
            "Case Code": "SYN-0019",
            "Synthetic Person Ref": "SYN-P-19",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-26T15:00:00+08:00",
            "First Assessment": "2026-11-27T08:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C",
            "_case": "attempted, not seen -> still outstanding"
          },
          {
            "Case Code": "SYN-0020",
            "Synthetic Person Ref": "SYN-P-20",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-27T07:00:00+08:00",
            "First Assessment": "2026-11-27T16:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A",
            "_case": "performed with next due set -> upcoming"
          }
        ]
      },
      {
        "label": "Synthetic snapshot B (day 2, 08:00; rows reordered)",
        "rows": [
          {
            "Case Code": "SYN-0020",
            "Synthetic Person Ref": "SYN-P-20",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-27T07:00:00+08:00",
            "First Assessment": "2026-11-27T16:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A"
          },
          {
            "Case Code": "SYN-0019",
            "Synthetic Person Ref": "SYN-P-19",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-26T15:00:00+08:00",
            "First Assessment": "2026-11-27T08:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C"
          },
          {
            "Case Code": "SYN-0018",
            "Synthetic Person Ref": "SYN-P-18",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-25T08:00:00+08:00",
            "First Assessment": "2026-11-26T09:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B"
          },
          {
            "Case Code": "SYN-0017",
            "Synthetic Person Ref": "SYN-P-17",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-27T22:00:00+08:00",
            "First Assessment": "2026-11-28T09:30:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A"
          },
          {
            "Case Code": "SYN-0015",
            "Synthetic Person Ref": "SYN-P-15",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-24T09:00:00+08:00",
            "First Assessment": "2026-11-24T13:00:00+08:00",
            "Expected Discharge": "2026-11-29T18:00:00+08:00",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A"
          },
          {
            "Case Code": "SYN-0014",
            "Synthetic Person Ref": "SYN-P-14",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-26T09:00:00+08:00",
            "First Assessment": "2026-11-27T12:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C"
          },
          {
            "Case Code": "SYN-0013",
            "Synthetic Person Ref": "SYN-P-13",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-27T13:00:00+08:00",
            "First Assessment": "2026-11-27T18:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Pending review",
            "Clinician": "Clinician B"
          },
          {
            "Case Code": "SYN-0012",
            "Synthetic Person Ref": "SYN-P-12",
            "Ward": "Ward S1",
            "Risk": "Unclear",
            "Admitted": "2026-11-27T12:00:00+08:00",
            "First Assessment": "2026-11-27T16:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A"
          },
          {
            "Case Code": "SYN-0011",
            "Synthetic Person Ref": "SYN-P-11",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-27T10:00:00+08:00",
            "First Assessment": "not recorded",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C"
          },
          {
            "Case Code": "SYN-0010",
            "Synthetic Person Ref": "SYN-P-10",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-28T09:00:00+08:00",
            "First Assessment": "2026-11-28T13:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician C"
          },
          {
            "Case Code": "SYN-0009",
            "Synthetic Person Ref": "SYN-P-09",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-20T09:00:00+08:00",
            "First Assessment": "2026-11-20T15:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "2026-11-24T12:00:00+08:00",
            "Status": "Discharged",
            "Clinician": "Clinician B"
          },
          {
            "Case Code": "SYN-0021",
            "Synthetic Person Ref": "SYN-P-09",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-28T20:00:00+08:00",
            "First Assessment": "2026-11-29T07:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B"
          },
          {
            "Case Code": "SYN-0007",
            "Synthetic Person Ref": "SYN-P-07",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-24T18:00:00+08:00",
            "First Assessment": "2026-11-25T11:00:00+08:00",
            "Expected Discharge": "2026-11-28T15:00:00+08:00",
            "Actual Discharge": "2026-11-28T16:00:00+08:00",
            "Status": "Discharged",
            "Clinician": "Clinician C"
          },
          {
            "Case Code": "SYN-0006",
            "Synthetic Person Ref": "SYN-P-06",
            "Ward": "Ward S3",
            "Risk": "High",
            "Admitted": "2026-11-23T16:00:00+08:00",
            "First Assessment": "2026-11-24T10:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A"
          },
          {
            "Case Code": "SYN-0005",
            "Synthetic Person Ref": "SYN-P-05",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-25T12:00:00+08:00",
            "First Assessment": "2026-11-26T10:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B"
          },
          {
            "Case Code": "SYN-0004",
            "Synthetic Person Ref": "SYN-P-04",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-25T09:00:00+08:00",
            "First Assessment": "2026-11-25T15:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B"
          },
          {
            "Case Code": "SYN-0003",
            "Synthetic Person Ref": "SYN-P-03",
            "Ward": "Ward S2",
            "Risk": "High",
            "Admitted": "2026-11-27T14:00:00+08:00",
            "First Assessment": "",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician B"
          },
          {
            "Case Code": "SYN-0002",
            "Synthetic Person Ref": "SYN-P-02",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-26T11:00:00+08:00",
            "First Assessment": "2026-11-27T09:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A"
          },
          {
            "Case Code": "SYN-0001",
            "Synthetic Person Ref": "SYN-P-01",
            "Ward": "Ward S1",
            "Risk": "High",
            "Admitted": "2026-11-26T10:00:00+08:00",
            "First Assessment": "2026-11-27T09:00:00+08:00",
            "Expected Discharge": "",
            "Actual Discharge": "",
            "Status": "Inpatient",
            "Clinician": "Clinician A"
          }
        ]
      }
    ],
    "demo_followups": [
      {
        "case_key": "SYN-0001",
        "due_at": "2026-11-29T15:00:00+08:00",
        "reason": "Synthetic clinician-set review"
      },
      {
        "case_key": "SYN-0017",
        "due_at": "2026-11-29T14:00:00+08:00",
        "reason": "Synthetic clinician-set review"
      },
      {
        "case_key": "SYN-0004",
        "due_at": "2026-11-29T11:30:00+08:00",
        "reason": "Synthetic clinician-set review"
      },
      {
        "case_key": "SYN-0018",
        "due_at": "2026-11-28T12:00:00+08:00",
        "reason": "Synthetic clinician-set review"
      },
      {
        "case_key": "SYN-0019",
        "due_at": "2026-11-29T09:00:00+08:00",
        "reason": "Synthetic clinician-set review",
        "events": [
          {
            "outcome": "attempted_not_seen",
            "performed_at": "2026-11-29T09:10:00+08:00",
            "reason": "Synthetic: not on ward at visit"
          }
        ]
      },
      {
        "case_key": "SYN-0020",
        "due_at": "2026-11-28T10:00:00+08:00",
        "reason": "Synthetic clinician-set review",
        "events": [
          {
            "outcome": "performed",
            "performed_at": "2026-11-28T17:00:00+08:00",
            "reason": "",
            "next_due_at": "2026-11-30T10:00:00+08:00",
            "next_due_reason": "Synthetic clinician-set next review"
          }
        ]
      },
      {
        "case_key": "SYN-0006",
        "due_at": "2026-11-30T09:00:00+08:00",
        "reason": "Synthetic clinician-set review"
      }
    ]
  };
}
