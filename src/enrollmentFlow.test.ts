/**
 * Unit tests — Enrollment Import: CreatedDate / LastModifiedDate are only
 * accepted by Salesforce on create, so existing COPs are sent without them.
 */
import { splitByExistence } from "./enrollmentFlow";

describe("splitByExistence", () => {
  const records = [
    {
      External_ID_4D__c: "ENR-1",
      Grade__c: "A",
      CreatedDate: "2024-12-05T09:09:33.000Z",
      LastModifiedDate: "2025-04-01T18:01:44.000Z",
    },
    {
      External_ID_4D__c: "ENR-2",
      Grade__c: "B",
      CreatedDate: "2025-07-18T23:35:02.000Z",
      LastModifiedDate: "2025-08-08T12:07:50.000Z",
    },
  ];

  it("keeps 4D audit dates on new records", () => {
    const { newRecords } = splitByExistence(records, new Set(["ENR-1"]));
    expect(newRecords).toHaveLength(1);
    expect(newRecords[0].CreatedDate).toBe("2025-07-18T23:35:02.000Z");
    expect(newRecords[0].LastModifiedDate).toBe("2025-08-08T12:07:50.000Z");
  });

  it("drops audit dates from existing records but keeps every other field", () => {
    const { existingRecords } = splitByExistence(records, new Set(["ENR-1"]));
    expect(existingRecords).toEqual([
      { External_ID_4D__c: "ENR-1", Grade__c: "A" },
    ]);
  });

  it("does not modify the input records", () => {
    splitByExistence(records, new Set(["ENR-1", "ENR-2"]));
    expect(records[0].CreatedDate).toBe("2024-12-05T09:09:33.000Z");
  });
});
