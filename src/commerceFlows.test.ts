/**
 * Unit tests for the pure mapping functions of the commerce flows
 * (Purchase Inventory, Purchase, Purchase Item, Payments). No network.
 */
import {
  TWO_YEAR_CUTOFF as REG_TWO_YEAR_CUTOFF,
  classifyRegistrationDate,
  isInScopeTermCourseId,
} from "./registrationFlow";
import { TWO_YEAR_CUTOFF as PURCHASE_TWO_YEAR_CUTOFF } from "./purchaseFlow";
import { TWO_YEAR_CUTOFF as PAYMENTS_TWO_YEAR_CUTOFF } from "./paymentsFlow";
import {
  parseDateTime4D,
  parseExpiry,
  mapCardType,
  pricebooksInLoadOrder,
  orderPricebook,
  registrationExtId,
  paymentToRefund,
  ORDER_FLOWS_CREATE_PAYMENTS,
} from "./commerceShared";
import {
  mapToCardPaymentMethod as mapRegistrationCpm,
  mapToOrder as mapRegistrationOrder,
  mapToRegistrationFeeItem,
  mapToPayment as mapRegistrationPayment,
  mapToStapItem,
  mapToRegistrationAdjustmentItem,
  resolveTaDiscountType,
  mapToDropItem,
  chooseDropLineEntry,
  priorRegistrationOrderId,
  stripOrderTempKeys,
  TEMP_PRIOR_REGISTRATION_KEY,
  applyAddressCorrection,
  applyRegistrationCorrections,
  isRealAddressChange,
  parseCorrectionRows,
  CARD_ADDRESS_FIELDS,
  ORDER_ADDRESS_FIELDS,
} from "./registrationFlow";
import { parsePriceBookNames, resolvePriceBooks } from "./courseUtils";
import { mapToProduct2 } from "./purchaseInventoryFlow";
import {
  mapToOrder,
  mapToPayment as mapPurchasePayment,
  mapToCardPaymentMethod,
  planOrderActivation,
} from "./purchaseFlow";
import {
  mapToOrderItem,
  newSkips,
  buildPricebookEntryNameMap,
} from "./purchaseItemFlow";
import {
  mapToPayment,
  newPaymentSkips,
  applyRefundLink,
  findRefundPayment,
  planDraftLoad,
  toProcessedUpdate,
  toPicklistValue,
  PAYMENT_SUB_TYPE_VALUES,
  PAYMENT_TYPE_VALUES,
} from "./paymentsFlow";

const logger = { warn: jest.fn() };

describe("commerceShared", () => {
  it("unpacks CC_Exp_Date", () => {
    expect(parseExpiry("610")).toEqual({ month: 6, year: 2010 });
    expect(parseExpiry("1020")).toEqual({ month: 10, year: 2020 });
    // Sample registration 592436117: "0330" → March 2030, not year 30.
    expect(parseExpiry("0330")).toEqual({ month: 3, year: 2030 });
    expect(parseExpiry("1")).toBeUndefined();
    expect(parseExpiry("1320")).toBeUndefined();
  });
  it("translates CC_Card_Type to the CardType picklist", () => {
    expect(mapCardType("Visa")).toBe("Visa");
    expect(mapCardType("MC")).toBe("Master Card");
    expect(mapCardType("MasterCard")).toBe("Master Card");
    expect(mapCardType("AmEx")).toBe("American Express");
    expect(mapCardType("AMEX")).toBe("American Express");
    expect(mapCardType("American Express")).toBe("American Express");
    expect(mapCardType("Discover")).toBeUndefined();
    expect(mapCardType("")).toBeUndefined();
  });
  it("parses 4D YYYYMMDDHHMMSS", () => {
    expect(parseDateTime4D("20250102030405")).toBe("2025-01-02T03:04:05.000Z");
    expect(parseDateTime4D("2.01E+13")).toBeNull();
    expect(parseDateTime4D("")).toBeNull();
  });
});

describe("Price Books config var (shared with the course flows)", () => {
  // Pricebook2 rows as the SOQL query in resolveConfiguredPricebooks returns them.
  const standard = {
    Id: "01sSTD",
    Name: "Standard Price Book",
    IsStandard: true,
    IsActive: true,
  };
  const scs = {
    Id: "01sSCS",
    Name: "StanfordContinuingStudies Price Book",
    IsStandard: false,
    IsActive: true,
  };
  const load = (names: string[], found: (typeof standard)[]) =>
    pricebooksInLoadOrder(resolvePriceBooks(names, found));

  it("loads Standard first, then the custom book, matching names case-insensitively", () => {
    const books = load(
      parsePriceBookNames(
        " stanfordcontinuingstudies price book , Standard Price Book,,standard price book ",
      ),
      [scs, standard],
    );
    expect(books.map((b) => b.id)).toEqual(["01sSTD", "01sSCS"]);
    expect(books[0].isStandard).toBe(true);
    expect(books[1].isStandard).toBe(false);
  });
  it("adds the Standard Price Book even when the config leaves it out", () => {
    const books = load(
      ["StanfordContinuingStudies Price Book"],
      [standard, scs],
    );
    expect(books.map((b) => b.name)).toEqual([
      "Standard Price Book",
      "StanfordContinuingStudies Price Book",
    ]);
  });
  it("loads only the Standard Price Book when the config is blank", () => {
    const books = load(parsePriceBookNames(""), [standard]);
    expect(books.map((b) => b.id)).toEqual(["01sSTD"]);
  });
  it("stops on a name that matches no price book", () => {
    expect(() =>
      load(["Standard Price Book", "Typo Book"], [standard]),
    ).toThrow(/Not found in Salesforce: "Typo Book"/);
  });
  it("stops on an inactive price book", () => {
    expect(() =>
      load(
        ["StanfordContinuingStudies Price Book"],
        [standard, { ...scs, IsActive: false }],
      ),
    ).toThrow(/Inactive in Salesforce: "StanfordContinuingStudies Price Book"/);
  });
  it("puts Orders in the custom book, or Standard when there is none", () => {
    expect(
      orderPricebook(
        load(
          ["Standard Price Book", "StanfordContinuingStudies Price Book"],
          [standard, scs],
        ),
      ).id,
    ).toBe("01sSCS");
    expect(orderPricebook(load(["Standard Price Book"], [standard])).id).toBe(
      "01sSTD",
    );
  });
});

describe("Purchase Inventory → Product2", () => {
  it("maps name/code/active and gates the unit picklist", () => {
    const p = mapToProduct2(
      {
        ID: "1",
        Item_Type: "Manuscript_Surcharge",
        Description: "Surcharge",
        Unit_Description: "per 1,000 words",
        Active: "TRUE",
      },
      logger,
    );
    expect(p).toMatchObject({
      External_ID_4D__c: "1",
      Name: "Manuscript_Surcharge",
      ProductCode: "Manuscript_Surcharge",
      IsActive: true,
      QuantityUnitOfMeasure: "per 1,000 words",
    });
  });
  it.each([
    "Each",
    "per 1,000 words",
    "per application cycle",
    "First one is free, $10 charged for each additional",
    "per course",
  ])("writes the source unit %p", (unit) => {
    const p = mapToProduct2(
      { ID: "3", Item_Type: "X", Unit_Description: unit },
      logger,
    );
    expect(p?.QuantityUnitOfMeasure).toBe(unit);
  });
  it("leaves an unknown unit blank", () => {
    const p = mapToProduct2(
      { ID: "4", Item_Type: "X", Unit_Description: "per page" },
      logger,
    );
    expect(p).not.toHaveProperty("QuantityUnitOfMeasure");
  });
  it("skips a row with no Item_Type", () => {
    expect(mapToProduct2({ ID: "2" }, logger)).toBeNull();
  });
});

describe("Purchase → Order / Payment / CardPaymentMethod", () => {
  const row = {
    ID: "2",
    Student_ID: "90475274",
    Purchase_Date: "6/6/2026",
    Status: "Paid",
    Notes: "n",
    Message: "m",
    CC_Last_Four: "224",
    CC_Exp_Date: "1020",
    CC_Card_Type: "MC",
    CC_Amt: "200",
    CC_Transaction_ID: "36100405",
    Balance_Due: "0",
  };
  it("prefixes ext ids, forces Draft, joins Notes+Message, sets the pricebook", () => {
    const o = mapToOrder(row, "01s000000000001");
    expect(o).toMatchObject({
      External_ID_4D__c: "PUR-2",
      Status: "Draft",
      EffectiveDate: "2026-06-06",
      Pricebook2Id: "01s000000000001",
      Description: "n\n\nm",
      BalanceDue__c: 0,
      "Account.Student_ID_4D__c": "90475274",
    });
    expect(o).not.toHaveProperty("TotalAmount");
  });
  it("maps CC_Transaction_ID to OrderReferenceNumber, like Registration (2026-11-11)", () => {
    const o = mapToOrder(row, "x");
    expect(o).toMatchObject({ OrderReferenceNumber: "36100405" });
    expect(o).not.toHaveProperty("Payment_Transaction_Id__c");
  });
  it("leaves OrderReferenceNumber out when CC_Transaction_ID is blank", () => {
    expect(
      mapToOrder({ ...row, CC_Transaction_ID: "" }, "x"),
    ).not.toHaveProperty("OrderReferenceNumber");
  });
  it("does not write the old Balance_Due__c field", () => {
    expect(mapToOrder(row, "x")).not.toHaveProperty("Balance_Due__c");
  });
  it("skips an Order with no Purchase_Date", () => {
    expect(mapToOrder({ ...row, Purchase_Date: "" }, "x")).toBeNull();
  });
  it("maps the card and a Capture payment", () => {
    expect(mapToCardPaymentMethod(row)).toMatchObject({
      External_ID_4D__c: "PUR-2",
      ExpiryMonth: 10,
      ExpiryYear: 2020,
      CardLastFour: 224,
    });
    expect(mapPurchasePayment(row, logger)).toMatchObject({
      External_ID_4D__c: "PUR-2",
      Type: "Capture",
      Amount: 200,
    });
    expect(mapPurchasePayment({ ...row, CC_Amt: "0" }, logger)).toBeNull();
  });
  it("translates MC and leaves an unknown card brand blank, counting it", () => {
    expect(
      mapToCardPaymentMethod({ ...row, CC_Card_Type: "MC" }),
    ).toMatchObject({
      CardType: "Master Card",
    });
    const unknown = new Map<string, number>();
    const cpm = mapToCardPaymentMethod(
      { ...row, CC_Card_Type: "Discover" },
      unknown,
    );
    expect(cpm).not.toHaveProperty("CardType");
    expect(unknown.get("Discover")).toBe(1);
  });
});

describe("Purchase Item → OrderItem", () => {
  const caches = {
    pricebookEntryByProductName: buildPricebookEntryNameMap([
      { Id: "01u000000000001", Product2: { Name: "Transcript" } },
    ]).map,
    existingOrderExtIds: new Set(["PUR-68"]),
  };
  const row = {
    ID: "101",
    Purchase_ID: "68",
    Item_Type: "Transcript",
    Unit_Price: "10",
    Quantity: "2",
    Extended_Amount: "20",
    Description: "Transcript fee",
    Unit_Description: "each",
    Ref_Record_ID: "15182",
  };
  it("maps a line and never writes TotalAmount/TotalPrice", () => {
    const skips = newSkips();
    const i = mapToOrderItem(row, caches, skips, logger);
    expect(i).toMatchObject({
      External_ID_4D__c: "PIT-101",
      "Order.External_ID_4D__c": "PUR-68",
      PricebookEntryId: "01u000000000001",
      UnitPrice: 10,
      Quantity: 2,
      Unit_Description__c: "each",
      Ref_Record_ID__c: "15182",
    });
    expect(i).not.toHaveProperty("TotalPrice");
  });
  it("skips lines whose Order or product is missing", () => {
    const skips = newSkips();
    expect(
      mapToOrderItem({ ...row, Purchase_ID: "999" }, caches, skips, logger),
    ).toBeNull();
    expect(
      mapToOrderItem({ ...row, Item_Type: "Nope" }, caches, skips, logger),
    ).toBeNull();
    expect(skips.orderNotLoaded).toBe(1);
    expect(skips.unmatchedProducts.get("Nope")).toBe(1);
  });
  it("records each skipped row with its reason for the Skipped tab", () => {
    const skips = newSkips();
    const run = (o: Record<string, string>) =>
      mapToOrderItem({ ...row, ...o }, caches, skips, logger);
    run({ ID: "" });
    run({ Purchase_ID: "0" });
    run({ Purchase_ID: "999" });
    run({ Item_Type: "Nope" });
    run({ Quantity: "0" });
    run({ Unit_Price: "abc" });
    run({}); // sent — not recorded
    expect(skips.records).toHaveLength(6);
    expect(skips.records.map((r) => r.reason)).toEqual([
      "No Purchase Item ID",
      "No Purchase_ID",
      expect.stringContaining("PUR-999"),
      expect.stringContaining('"Nope"'),
      expect.stringContaining("Quantity"),
      expect.stringContaining("Unit_Price"),
    ]);
    expect(skips.records[2].row.Purchase_ID).toBe("999");
    expect(skips).toMatchObject({ noId: 1, badQuantity: 1, badUnitPrice: 1 });
  });
});

describe("Registration Import — REG- external ids", () => {
  const row = {
    ID: "560585",
    CC_Card_Type: "Visa",
    CC_Last_Four: "1111",
    CC_Exp_Date: "12/27",
    CC_Amt: "510",
  };
  it("builds REG-{id}", () => {
    expect(registrationExtId("560585")).toBe("REG-560585");
  });
  it("writes REG-{Registration.ID} on CardPaymentMethod, Order and Payment", () => {
    expect(mapRegistrationCpm(row)?.External_ID_4D__c).toBe("REG-560585");
    expect(
      mapRegistrationOrder(row, logger, "01s000000000001")?.External_ID_4D__c,
    ).toBe("REG-560585");
    expect(mapRegistrationPayment(row, logger)?.External_ID_4D__c).toBe(
      "REG-560585",
    );
  });
});

describe("Payments → Payment / Refund", () => {
  // PaymentGroups in the org carry the REG- key; the Payments row has the raw id.
  const groups = new Set(["REG-560585"]);
  const row = {
    ID: "1",
    Student_ID: "90471855",
    Registration_ID: "560585",
    Transcript_Request_ID: "0",
    Payment_Type: "CC",
    Payment_Sub_Type: "STAP",
    Payment_Source: "HOP",
    Transaction_No: "3872081732170178147362",
    Sales_Amount: "510",
    Refund_Amount: "0",
    Date_Time_New: "20260102030405",
    Freeze: "True",
  };
  it("maps a payment row through the PaymentGroup with type, sub type, freeze and STAP", () => {
    const m = mapToPayment(row, groups, newPaymentSkips(), logger, "load");
    expect(m?.refund).toBeUndefined();
    expect(m?.payment).toMatchObject({
      External_ID_4D__c: "PAY-1",
      "PaymentGroup.External_ID_4D__c": "REG-560585",
      "Account.Student_ID_4D__c": "90471855",
      Type: "Capture",
      Status: "Draft",
      ProcessingMode: "External",
      Amount: 510,
      Date: "2026-01-02T03:04:05.000Z",
      GatewayRefNumber: "3872081732170178147362",
      Payment_Source__c: "HOP",
      Payment_Type__c: "CC",
      Payment_Sub_Type__c: "STAP",
      Freeze__c: true,
      STAP_Amount__c: 510,
    });
    expect(m?.payment).not.toHaveProperty(
      "Transcript_Request__r.External_ID_4D__c",
    );
  });
  it("matches picklist values without case and leaves unknown values blank", () => {
    expect(toPicklistValue("AMEX", PAYMENT_SUB_TYPE_VALUES)).toBe("AmEx");
    expect(toPicklistValue(" check ", PAYMENT_TYPE_VALUES)).toBe("Check");
    expect(toPicklistValue("", PAYMENT_TYPE_VALUES)).toBeUndefined();
    const s = newPaymentSkips();
    const m = mapToPayment(
      { ...row, Payment_Sub_Type: "Bitcoin" },
      groups,
      s,
      logger,
      "load",
    );
    expect(m?.payment).not.toHaveProperty("Payment_Sub_Type__c");
    expect(m?.payment).not.toHaveProperty("STAP_Amount__c");
    expect(s.unknownPicklistValue).toBe(1);
  });
  it("maps a refund row (Sales_Amount 0) to a Refund on the drop registration's group", () => {
    const m = mapToPayment(
      {
        ...row,
        ID: "4",
        Payment_Sub_Type: "Visa",
        Sales_Amount: "0",
        Refund_Amount: "300",
        Reason: "Dropped",
      },
      groups,
      newPaymentSkips(),
      logger,
      "load",
    );
    expect(m?.payment).toBeUndefined();
    expect(m?.registrationId).toBe("560585");
    expect(m?.refund).toEqual({
      External_ID_4D__c: "PAY-4",
      Status: "Draft",
      ProcessingMode: "External",
      Date: "2026-01-02T03:04:05.000Z",
      "Account.Student_ID_4D__c": "90471855",
      "PaymentGroup.External_ID_4D__c": "REG-560585",
      GatewayRefNumber: "3872081732170178147362",
      Comments: "Dropped",
      Amount: 300,
      Type: "NonReferenced",
    });
  });
  it("puts a STAP refund's amount in STAP_Refund_Amount__c, with Amount 0 and status Completed", () => {
    const m = mapToPayment(
      { ...row, ID: "295230", Sales_Amount: "0", Refund_Amount: "510" },
      groups,
      newPaymentSkips(),
      logger,
      "load",
    );
    expect(m?.refund).toMatchObject({
      External_ID_4D__c: "PAY-295230",
      Amount: 0,
      STAP_Refund_Amount__c: 510,
      STAP_Refund_Status__c: "Completed",
    });
    expect(m?.refund).not.toHaveProperty("Card_Amount__c");
  });
  it("skips rows with no amount at all", () => {
    const s = newPaymentSkips();
    expect(
      mapToPayment(
        { ...row, Sales_Amount: "0", Refund_Amount: "0" },
        groups,
        s,
        logger,
        "load",
      ),
    ).toBeNull();
    expect(s.zeroAmount).toBe(1);
  });
  it("does not match a PaymentGroup keyed with the raw (unprefixed) Registration id", () => {
    const s = newPaymentSkips();
    const m = mapToPayment(row, new Set(["560585"]), s, logger, "load");
    expect(m?.payment).not.toHaveProperty("PaymentGroup.External_ID_4D__c");
    expect(s.registrationPaymentGroupMissing).toBe(1);
  });
  it("loads a row before the cutoff only when its Order is in Salesforce", () => {
    const old = { ...row, Date_Time_New: "20240801000000" };
    const s1 = newPaymentSkips();
    expect(
      mapToPayment(old, groups, s1, logger, "load")?.payment,
    ).toMatchObject({ "PaymentGroup.External_ID_4D__c": "REG-560585" });
    expect(s1.loadedBeforeCutoff).toBe(1);
    const s2 = newPaymentSkips();
    expect(mapToPayment(old, new Set(), s2, logger, "load")).toBeNull();
    expect(s2.outOfScope).toBe(1);
    expect(s2.registrationPaymentGroupMissing).toBe(0);
    const s3 = newPaymentSkips();
    expect(
      mapToPayment({ ...row, Date_Time_New: "" }, groups, s3, logger, "load"),
    ).toBeNull();
    expect(s3.outOfScope).toBe(1);
  });
  it("loads an in-scope row without the link when its registration is not in Salesforce; skip mode drops it", () => {
    const s2 = newPaymentSkips();
    const unlinked = mapToPayment(
      { ...row, Registration_ID: "1" },
      groups,
      s2,
      logger,
      "load",
    );
    expect(unlinked?.payment).toMatchObject({
      External_ID_4D__c: "PAY-1",
      Amount: 510,
      "Account.Student_ID_4D__c": "90471855",
    });
    expect(unlinked?.payment).not.toHaveProperty(
      "PaymentGroup.External_ID_4D__c",
    );
    expect(s2.registrationPaymentGroupMissing).toBe(1);
    const s3 = newPaymentSkips();
    expect(mapToPayment(row, groups, s3, logger, "skip")).toBeNull();
    expect(s3.skippedRegistrationLinked).toBe(1);
  });
});

describe("Payments → refund linked to the prior registration's payment (2026-11-19)", () => {
  const refundRow = (registrationId: string) => ({
    registrationId,
    refund: {
      External_ID_4D__c: "PAY-253439",
      Amount: 152,
      Type: "NonReferenced",
    },
  });
  // Drop 592386482 was made from 592384472 (Order.Prior_Registration__c).
  const priors = new Map([["REG-592386482", "REG-592384472"]]);
  it("links to the only payment on the prior registration", () => {
    const found = findRefundPayment(
      refundRow("592386482"),
      priors,
      new Map([["REG-592384472", ["PAY-251853"]]]),
    );
    expect(found).toEqual({ paymentExtId: "PAY-251853" });
    expect(
      applyRefundLink(refundRow("592386482").refund, "PAY-251853"),
    ).toEqual({
      External_ID_4D__c: "PAY-253439",
      Amount: 152,
      Type: "Referenced",
      "Payment__r.External_ID_4D__c": "PAY-251853",
    });
  });
  it("leaves the refund NonReferenced when there is no single payment to point to", () => {
    expect(
      findRefundPayment(
        refundRow("592386482"),
        priors,
        new Map([["REG-592384472", ["PAY-1", "PAY-2"]]]),
      ),
    ).toEqual({ miss: "priorHasSeveralPayments" });
    expect(
      findRefundPayment(refundRow("592386482"), priors, new Map()),
    ).toEqual({ miss: "priorHasNoPayment" });
    expect(findRefundPayment(refundRow("999"), priors, new Map())).toEqual({
      miss: "noPriorRegistration",
    });
    expect(findRefundPayment(refundRow(""), priors, new Map())).toEqual({
      miss: "noRegistration",
    });
    const unlinked = applyRefundLink(
      {
        ...refundRow("592386482").refund,
        Type: "Referenced",
        "Payment__r.External_ID_4D__c": "PAY-1",
      },
      undefined,
    );
    expect(unlinked.Type).toBe("NonReferenced");
    expect(unlinked).not.toHaveProperty("Payment__r.External_ID_4D__c");
  });
  it("uses the row's own payment when one row carries both amounts", () => {
    expect(
      findRefundPayment(
        {
          ...refundRow("592386482"),
          payment: { External_ID_4D__c: "PAY-253439" },
        },
        priors,
        new Map(),
      ),
    ).toEqual({ paymentExtId: "PAY-253439" });
  });
});

describe("Payments → two rounds: Draft load, then Processed (2026-11-19)", () => {
  const rec = (id: string) => ({
    External_ID_4D__c: id,
    Status: "Draft",
    ProcessingMode: "External",
    Amount: 10,
  });
  it("sends new records as mapped, existing Draft without ProcessingMode, and never re-sends Processed / Canceled", () => {
    const plan = planDraftLoad(
      [rec("PAY-1"), rec("PAY-2"), rec("PAY-3"), rec("PAY-4")],
      new Map([
        ["PAY-2", "Draft"],
        ["PAY-3", "Processed"],
        ["PAY-4", "Canceled"],
      ]),
    );
    expect(plan.send).toEqual([
      rec("PAY-1"),
      { External_ID_4D__c: "PAY-2", Status: "Draft", Amount: 10 },
    ]);
    expect(plan.existingDraft).toBe(1);
    expect(plan.alreadyFinal).toBe(2);
  });
  it("round 2 sends only the key and Status = Processed", () => {
    expect(toProcessedUpdate("PAY-7")).toEqual({
      External_ID_4D__c: "PAY-7",
      Status: "Processed",
    });
  });
});

describe("Purchase → Order activation (2 rounds)", () => {
  const order = (n: string) => ({
    External_ID_4D__c: `PUR-${n}`,
    Status: "Draft",
    Pricebook2Id: "01s",
  });
  const existing = new Map([
    [
      "PUR-2",
      { id: "801A", status: "Draft", hasItems: true, discountType: null },
    ],
    [
      "PUR-3",
      { id: "801B", status: "Draft", hasItems: false, discountType: null },
    ],
    [
      "PUR-4",
      { id: "801C", status: "Activated", hasItems: true, discountType: null },
    ],
  ]);
  const orders = ["1", "2", "3", "4"].map(order);

  it("round 1: new + Draft orders sent as Draft, Activated skipped", () => {
    const plan = planOrderActivation(orders, existing, false);
    expect(plan.toUpsert.map((o) => o.External_ID_4D__c)).toEqual([
      "PUR-1",
      "PUR-2",
      "PUR-3",
    ]);
    expect(plan.toUpsert.every((o) => o.Status === "Draft")).toBe(true);
    expect(plan.activating).toBe(0);
    expect([...plan.alreadyActivated.keys()]).toEqual(["PUR-4"]);
  });

  it("round 2: Draft with items → Activated only; Draft without items left; new created Draft", () => {
    const plan = planOrderActivation(orders, existing, true);
    expect(plan.toUpsert).toEqual([
      order("1"),
      { External_ID_4D__c: "PUR-2", Status: "Activated" },
    ]);
    expect(plan.activating).toBe(1);
    expect(plan.draftWithoutItems).toEqual(["PUR-3"]);
    expect(plan.alreadyActivated.get("PUR-4")).toBe("801C");
  });
});

describe("Card last four (Number(4,0) in the org, 2026-11-04)", () => {
  it("is sent as a number, so a leading zero is not kept", () => {
    expect(
      mapRegistrationCpm({ ID: "592436050", CC_Last_Four: "0418" }),
    ).toMatchObject({ CardLastFour: 418 });
  });
});

describe("Card brand + expiry year (UAT picklist, 2026-11-05)", () => {
  it("maps sample registration 592436117 (Visa, 0330)", () => {
    expect(
      mapRegistrationCpm({
        ID: "592436117",
        CC_Card_Type: "Visa",
        CC_Exp_Date: "0330",
        CC_Last_Four: "6346",
      }),
    ).toMatchObject({
      CardType: "Visa",
      ExpiryMonth: 3,
      ExpiryYear: 2030,
      CardLastFour: 6346,
    });
  });
  it("translates AmEx and counts an unknown brand", () => {
    expect(
      mapRegistrationCpm({ ID: "1", CC_Card_Type: "AmEx", CC_Last_Four: "1" }),
    ).toMatchObject({ CardType: "American Express" });
    const unknown = new Map<string, number>();
    const cpm = mapRegistrationCpm(
      { ID: "2", CC_Card_Type: "Discover", CC_Last_Four: "1" },
      unknown,
    );
    expect(cpm).not.toHaveProperty("CardType");
    expect(unknown.get("Discover")).toBe(1);
  });
});

describe("Negative CC_Amt → Refund (2026-11-04)", () => {
  it("turns a negative Registration payment into an Unreferenced Refund", () => {
    const payment = mapRegistrationPayment(
      {
        ID: "592436039",
        Student_ID: "90962958",
        CC_Amt: "-165",
        CC_Transaction_ID_Date_Entered: "3/30/2026",
      },
      logger,
    );
    expect(payment?.Amount).toBe(-165);
    expect(paymentToRefund(payment!)).toEqual({
      External_ID_4D__c: "REG-592436039",
      Type: "Unreferenced",
      Status: "Processed",
      ProcessingMode: "External",
      Amount: 165,
      "Account.Student_ID_4D__c": "90962958",
      EffectiveDate: "2026-03-30",
    });
  });
  it("does the same for a negative Purchase payment", () => {
    const payment = mapPurchasePayment({ ID: "7", CC_Amt: "-20" }, logger);
    expect(paymentToRefund(payment!)).toMatchObject({
      External_ID_4D__c: "PUR-7",
      Type: "Unreferenced",
      Amount: 20,
    });
  });
});

describe("Registration Import — registration fee OrderItem", () => {
  const log = { warn: jest.fn() };
  const reg = (o: Record<string, string>) =>
    mapRegistrationOrder(
      {
        Student_ID: "91062806",
        Registration_Date: "3/16/2026",
        ...o,
      },
      log,
      "01sORDERBOOK",
    )!;

  it("adds a $35 fee line to registration 592434586 (610 course + 35 fee = 645)", () => {
    const order = reg({
      ID: "592434586",
      Reg_Fee: "35",
      Courses_Subtotal: "610",
    });
    expect(mapToRegistrationFeeItem(order, "01uFEE")).toEqual({
      External_ID_4D__c: "REG-FEE-592434586",
      "Order.External_ID_4D__c": "REG-592434586",
      PricebookEntryId: "01uFEE",
      UnitPrice: 35,
      Quantity: 1,
      Type: "Order Product",
      "Student__r.Student_ID_4D__c": "91062806",
    });
  });

  it("creates no fee line when Reg_Fee is 0 or blank (drop 592436118)", () => {
    expect(
      mapToRegistrationFeeItem(
        reg({ ID: "592436118", Reg_Fee: "0" }),
        "01uFEE",
      ),
    ).toBeNull();
    expect(
      mapToRegistrationFeeItem(reg({ ID: "592436119", Reg_Fee: "" }), "01uFEE"),
    ).toBeNull();
  });

  it("keeps a negative fee as-is", () => {
    const item = mapToRegistrationFeeItem(
      reg({ ID: "7", Reg_Fee: "-35" }),
      "01uFEE",
    );
    expect(item?.UnitPrice).toBe(-35);
  });
});

describe("Registration Import — prior registration, STAP and drop lines (2026-11-05 standup)", () => {
  const log = { warn: jest.fn() };
  const reg = (o: Record<string, string>) =>
    mapRegistrationOrder(
      { Student_ID: "91062806", Registration_Date: "3/16/2026", ...o },
      log,
      "01sORDERBOOK",
    )!;
  // Add 592434586 (STAP) and its drop 592436118, signs as in the file.
  const add = () =>
    reg({
      ID: "592434586",
      Courses_Subtotal: "610",
      Reg_Fee: "35",
      Discount_Amt: "-645",
      Discount_Type: "STAP",
    });
  const drop = () =>
    reg({
      ID: "592436118",
      Prior_Registration_ID: "592434586",
      Courses_Subtotal: "-610",
      Reg_Fee: "0",
      Discount_Amt: "610",
      Discount_Type: "STAP",
    });

  it("STAP line = Discount_Amt as signed: -645 on the add, +610 on the drop", () => {
    expect(mapToStapItem(add(), "01uSTAP")).toEqual({
      External_ID_4D__c: "REG-STAP-592434586",
      "Order.External_ID_4D__c": "REG-592434586",
      PricebookEntryId: "01uSTAP",
      UnitPrice: -645,
      Quantity: 1,
      Type: "Order Product",
      "Student__r.Student_ID_4D__c": "91062806",
    });
    expect(mapToStapItem(drop(), "01uSTAP")?.UnitPrice).toBe(610);
  });

  it("STAP line uses -415 for 592436117 ($415 course + $35 fee - $415 = $35 paid)", () => {
    const order = reg({
      ID: "592436117",
      Courses_Subtotal: "415",
      Reg_Fee: "35",
      Discount_Amt: "-415",
      Discount_Type: "STAP",
    });
    expect(mapToStapItem(order, "01uSTAP")?.UnitPrice).toBe(-415);
  });

  it("no STAP line for other discount types or a zero amount", () => {
    expect(
      mapToStapItem(
        reg({ ID: "1", Discount_Amt: "-50", Discount_Type: "65+" }),
        "x",
      ),
    ).toBeNull();
    expect(
      mapToStapItem(
        reg({ ID: "2", Discount_Amt: "0", Discount_Type: "STAP" }),
        "x",
      ),
    ).toBeNull();
  });

  it("carries Prior_Registration_ID as a temp key that never uploads", () => {
    const order = drop();
    expect(order[TEMP_PRIOR_REGISTRATION_KEY]).toBe("592434586");
    expect(stripOrderTempKeys(order)).not.toHaveProperty(
      TEMP_PRIOR_REGISTRATION_KEY,
    );
    expect(add()).not.toHaveProperty(TEMP_PRIOR_REGISTRATION_KEY);
    expect(reg({ ID: "3", Prior_Registration_ID: "0" })).not.toHaveProperty(
      TEMP_PRIOR_REGISTRATION_KEY,
    );
  });

  it("links the prior Order only when it is in Salesforce", () => {
    const inOrg = new Map([["REG-592434586", "801PRIOR"]]);
    expect(priorRegistrationOrderId(drop(), inOrg)).toBe("801PRIOR");
    expect(priorRegistrationOrderId(drop(), new Map())).toBeUndefined();
    expect(priorRegistrationOrderId(add(), inOrg)).toBeUndefined();
  });

  it("drop line = Courses_Subtotal (-610) with the prior course's product", () => {
    const chosen = chooseDropLineEntry(-610, [
      {
        pricebookEntryId: "01uCOM02",
        unitPrice: 610,
        courseOfferingId: "a0CCOM",
      },
    ]);
    expect(
      mapToDropItem(drop(), chosen!.pricebookEntryId, chosen!.courseOfferingId),
    ).toEqual({
      External_ID_4D__c: "REG-DROP-592436118",
      "Order.External_ID_4D__c": "REG-592436118",
      PricebookEntryId: "01uCOM02",
      UnitPrice: -610,
      Quantity: 1,
      Type: "Order Product",
      "Student__r.Student_ID_4D__c": "91062806",
      Course_Offering__c: "a0CCOM",
    });
    expect(mapToDropItem(add(), "x")).toBeNull(); // not a drop
  });

  it("picks the prior course by price, else falls back", () => {
    const lines = [
      { pricebookEntryId: "A", unitPrice: 610 },
      { pricebookEntryId: "B", unitPrice: 300 },
    ];
    expect(chooseDropLineEntry(-610, lines)?.pricebookEntryId).toBe("A");
    expect(chooseDropLineEntry(-999, lines)).toBeNull();
    expect(chooseDropLineEntry(-610, [])).toBeNull();
    expect(
      chooseDropLineEntry(-610, [
        { pricebookEntryId: "A", unitPrice: 610 },
        { pricebookEntryId: "A", unitPrice: 610 },
      ])?.pricebookEntryId,
    ).toBe("A");
  });

  it("sample Orders total as Trevor described", () => {
    const sum = (xs: (number | undefined)[]) =>
      xs.reduce<number>((a, b) => a + (b ?? 0), 0);
    // 592434586: course 610 (ENR- line) + fee 35 + STAP -645 = 0
    expect(
      sum([
        610,
        mapToRegistrationFeeItem(add(), "f")?.UnitPrice as number,
        mapToStapItem(add(), "s")?.UnitPrice as number,
      ]),
    ).toBe(0);
    // 592436118: drop -610 + STAP +610 = 0
    expect(
      sum([
        mapToDropItem(drop(), "d")?.UnitPrice as number,
        mapToStapItem(drop(), "s")?.UnitPrice as number,
      ]),
    ).toBe(0);
  });
});

describe("Registration Import — adjustment line and discount names (2026-11-11)", () => {
  const log = { warn: jest.fn() };
  const reg = (o: Record<string, string>) =>
    mapRegistrationOrder(
      { Student_ID: "62234924", Registration_Date: "10/15/2025", ...o },
      log,
      "01sORDERBOOK",
    )!;

  it("adds an adjustment line so waived 592420813 totals $0, not $575", () => {
    // Real row: Courses_Subtotal 540 (BUS 187), Reg_Fee 35, Adjustment -575, CC_Amt 0 (NOFEE)
    const order = reg({
      ID: "592420813",
      Courses_Subtotal: "540",
      Reg_Fee: "35",
      Adjustment: "-575",
    });
    expect(order.Adjustment__c).toBe(-575);
    expect(mapToRegistrationAdjustmentItem(order, "01uADJ")).toEqual({
      External_ID_4D__c: "REG-ADJ-592420813",
      "Order.External_ID_4D__c": "REG-592420813",
      PricebookEntryId: "01uADJ",
      UnitPrice: -575,
      Quantity: 1,
      Type: "Order Product",
      "Student__r.Student_ID_4D__c": "62234924",
    });
    const total =
      540 +
      (mapToRegistrationFeeItem(order, "f")?.UnitPrice as number) +
      (mapToRegistrationAdjustmentItem(order, "a")?.UnitPrice as number);
    expect(total).toBe(0);
  });

  it("no adjustment line when Adjustment is 0 or blank", () => {
    expect(
      mapToRegistrationAdjustmentItem(reg({ ID: "1", Adjustment: "0" }), "a"),
    ).toBeNull();
    expect(mapToRegistrationAdjustmentItem(reg({ ID: "2" }), "a")).toBeNull();
  });

  it("translates SBSAA and PROMO- codes to existing picklist values", () => {
    expect(resolveTaDiscountType("SBSAA")).toBe("SBSAA Member");
    expect(resolveTaDiscountType("PROMO-J2h2PM3vlw")).toBe("Promo Code");
    expect(resolveTaDiscountType("Medical Center")).toBe("Stanford Healthcare");
    expect(resolveTaDiscountType("Teacher")).toBe("Teacher");
    // Still no picklist value: loads blank
    expect(resolveTaDiscountType("Staff, No STAP")).toBeUndefined();
    expect(resolveTaDiscountType("Financial Aid")).toBeUndefined();
    expect(resolveTaDiscountType("Century Club")).toBeUndefined();
  });
});

describe("Payments source (decided 2026-11-08)", () => {
  const base = {
    ID: "77",
    Student_ID: "90471855",
    Registration_ID: "0",
    Sales_Amount: "20",
    Date_Time_New: "20260102030405",
  };
  it("Registration and Purchase do not create Payment or Refund records", () => {
    expect(ORDER_FLOWS_CREATE_PAYMENTS).toBe(false);
  });
  it("links a Purchase_ID payment to the PUR- PaymentGroup", () => {
    const s = newPaymentSkips();
    const m = mapToPayment(
      { ...base, Purchase_ID: "12" },
      new Set(["PUR-12"]),
      s,
      logger,
      "load",
    );
    expect(m?.payment).toMatchObject({
      External_ID_4D__c: "PAY-77",
      "PaymentGroup.External_ID_4D__c": "PUR-12",
      Amount: 20,
    });
  });
  it("loads a Purchase_ID payment without the link when its PUR- PaymentGroup is not in the org", () => {
    const s = newPaymentSkips();
    const m = mapToPayment(
      { ...base, Purchase_ID: "13" },
      new Set(["PUR-12"]),
      s,
      logger,
      "load",
    );
    expect(m?.payment).toMatchObject({
      External_ID_4D__c: "PAY-77",
      Amount: 20,
    });
    expect(m?.payment).not.toHaveProperty("PaymentGroup.External_ID_4D__c");
    expect(s.purchasePaymentGroupMissing).toBe(1);
  });
  it("falls back to the Purchase when the Registration's group is missing", () => {
    const m = mapToPayment(
      { ...base, Registration_ID: "999", Purchase_ID: "12" },
      new Set(["PUR-12"]),
      newPaymentSkips(),
      logger,
      "load",
    );
    expect(m?.payment?.["PaymentGroup.External_ID_4D__c"]).toBe("PUR-12");
  });
  it("links a Transcript_Request_ID only when the request is in Salesforce", () => {
    const transcripts = new Set(["5001"]);
    const s = newPaymentSkips();
    const linked = mapToPayment(
      { ...base, Transcript_Request_ID: "5001" },
      new Set(),
      s,
      logger,
      "load",
      transcripts,
    );
    expect(linked?.payment?.["Transcript_Request__r.External_ID_4D__c"]).toBe(
      "5001",
    );
    const orphan = mapToPayment(
      { ...base, Transcript_Request_ID: "5002", Sales_Amount: "15" },
      new Set(),
      s,
      logger,
      "load",
      transcripts,
    );
    expect(orphan?.payment).toMatchObject({
      Amount: 15,
      "Account.Student_ID_4D__c": "90471855",
    });
    expect(orphan?.payment).not.toHaveProperty(
      "Transcript_Request__r.External_ID_4D__c",
    );
    expect(s.transcriptRequestMissing).toBe(1);
  });
  it("uses Registration_ID when a row has both ids", () => {
    const s = newPaymentSkips();
    const m = mapToPayment(
      { ...base, Registration_ID: "560585", Purchase_ID: "12" },
      new Set(["REG-560585", "PUR-12"]),
      s,
      logger,
      "load",
    );
    expect(m?.payment?.["PaymentGroup.External_ID_4D__c"]).toBe("REG-560585");
    expect(s.bothRegistrationAndPurchase).toBe(1);
  });
  it("loads a payment with no Registration or Purchase (e.g. transcript fee) on the Account only", () => {
    const m = mapToPayment(
      { ...base, Sales_Amount: "15" },
      new Set(),
      newPaymentSkips(),
      logger,
      "load",
    );
    expect(m?.payment).not.toHaveProperty("PaymentGroup.External_ID_4D__c");
    expect(m?.payment).toMatchObject({
      Amount: 15,
      "Account.Student_ID_4D__c": "90471855",
    });
  });
});

describe("Registration Import — Order balance and discount type (decided 2026-11-09)", () => {
  const log = { warn: jest.fn() };
  const order = (o: Record<string, string>) =>
    mapRegistrationOrder(
      {
        ID: "592436117",
        Student_ID: "91055730",
        Registration_Date: "04/01/2026",
        ...o,
      },
      log,
      "01sORDERBOOK",
    )!;

  it("writes Balance_Due to BalanceDue__c, the same field Purchase uses", () => {
    const o = order({ Balance_Due: "0" });
    expect(o.BalanceDue__c).toBe(0);
    expect(o).not.toHaveProperty("Balance_Due__c");
  });

  it("maps Medical Center and Stanford Medical Center to Stanford Healthcare", () => {
    expect(order({ Discount_Type: "Medical Center" }).TA_Discount_Type__c).toBe(
      "Stanford Healthcare",
    );
    expect(
      order({ Discount_Type: "Stanford Medical Center" }).TA_Discount_Type__c,
    ).toBe("Stanford Healthcare");
  });

  it("still sends the 5 values the admin adds to the picklist", () => {
    for (const v of [
      "MLA",
      "SAA onetime",
      "Teacher",
      "Faculty",
      "World Affairs Council",
    ]) {
      expect(order({ Discount_Type: v }).TA_Discount_Type__c).toBe(v);
    }
  });
});

describe("Registration 2-year scope (date OR Fall 2024+ term)", () => {
  it("classifies Registration_Date against 2024-09-23 and the term-check guard", () => {
    expect(REG_TWO_YEAR_CUTOFF).toBe("2024-09-23");
    expect(classifyRegistrationDate("2024-09-23")).toBe("in");
    expect(classifyRegistrationDate("2026-01-05")).toBe("in");
    expect(classifyRegistrationDate("2024-09-22")).toBe("checkTerm");
    expect(classifyRegistrationDate("2024-01-01")).toBe("checkTerm");
    expect(classifyRegistrationDate("2023-12-31")).toBe("out");
    expect(classifyRegistrationDate(null)).toBe("out");
    expect(classifyRegistrationDate("")).toBe("out");
  });

  it("treats Fall 2024 (20241) and every later term as in scope", () => {
    expect(isInScopeTermCourseId("20241_BUS 62")).toBe(true);
    expect(isInScopeTermCourseId("20254_ART 132")).toBe(true);
    expect(isInScopeTermCourseId("20261_DAR 200")).toBe(true); // no upper limit
    expect(isInScopeTermCourseId("20234_BUS 62")).toBe(false); // Summer 2024
    expect(isInScopeTermCourseId("")).toBe(false);
    expect(isInScopeTermCourseId(undefined)).toBe(false);
    expect(isInScopeTermCourseId("ABC")).toBe(false);
  });

  it("Purchase and Payments each carry their own 2024-09-23 cutoff", () => {
    expect(PURCHASE_TWO_YEAR_CUTOFF).toBe("2024-09-23");
    expect(PAYMENTS_TWO_YEAR_CUTOFF).toBe("2024-09-23");
  });
});

// ── Registration Import correction sheet (CSP address corrections, 2026-12) ──

const CORRECTION_ORDER_HEADERS = [
  "External_ID_4D__c",
  "BillingStreet",
  "BillingCity",
  "Source - BillingCountryCode",
  "Source - BillingStateCode",
  "New Target - BillingCountryCode",
  "New Target - BillingStateCode",
  "BillingPostalCode",
  "Correction Notes",
];
const CORRECTION_CARD_HEADERS = [
  "External_ID_4D__c",
  "PaymentMethodStreet",
  "PaymentMethodCity",
  "Source - PaymentMethodCountryCode",
  "Source - PaymentMethodStateCode",
  "New Target - Payment Method Country Code",
  "New Target - Payment Method State Code",
  "PaymentMethodPostalCode",
];

describe("Registration correction sheet — parsing", () => {
  it("reads New Target country/state and city/postal code per External ID", () => {
    const map = parseCorrectionRows(
      [
        CORRECTION_ORDER_HEADERS,
        [
          "REG-592398126",
          "133-137 Fetter Lane",
          "London",
          "GB",
          "LO",
          "GB",
          "",
          "EC4A1BF",
          "CORRECTED",
        ],
        [
          "REG-592380658",
          "x",
          "San Juan",
          "PR",
          "PU",
          "us",
          "pr",
          "969",
          "CORRECTED",
        ],
        ["", "no id", "", "", "", "", "", "", ""],
      ],
      ORDER_ADDRESS_FIELDS,
    );
    expect(map.size).toBe(2);
    expect(map.get("REG-592398126")).toEqual({
      country: "GB",
      state: "",
      city: "London",
      postalCode: "EC4A1BF",
    });
    expect(map.get("REG-592380658")).toMatchObject({
      country: "US",
      state: "PR",
    });
  });

  it("matches the card tab's spaced headers", () => {
    const map = parseCorrectionRows(
      [
        CORRECTION_CARD_HEADERS,
        [
          "REG-592386866",
          "Hanebergstr. 28",
          "Munich",
          "DE",
          "BA",
          "DE",
          "",
          "80637",
        ],
      ],
      CARD_ADDRESS_FIELDS,
    );
    expect(map.get("REG-592386866")).toEqual({
      country: "DE",
      state: "",
      city: "Munich",
      postalCode: "80637",
    });
  });

  it("fails loudly when the New Target columns are missing", () => {
    expect(() =>
      parseCorrectionRows(
        [
          ["External_ID_4D__c", "BillingCity"],
          ["REG-1", "x"],
        ],
        ORDER_ADDRESS_FIELDS,
      ),
    ).toThrow(/New Target - BillingCountryCode/);
  });
});

describe("Registration correction sheet — real change vs Excel damage", () => {
  it.each([
    ["Munich", "80637", true],
    ["Ljubljana", "1133", true],
    ["SP5 2BT", "630001", true],
    ["1230", "01230", false],
    ["0", "00000", false],
    ["8023.0", "08023", false],
    ["2001-01-06 00:00:00", "1-6-1", false],
    ["1/6/2001", "1-6-1", false],
    ["London", "London", false],
    ["london", "London", false],
    ["Flat 105, Shriram", "Flat 105,  Shriram", false],
    ["", "Paris", false],
  ])("sheet %p vs TSV %p → real change %p", (sheet, tsv, expected) => {
    expect(isRealAddressChange(sheet, tsv)).toBe(expected);
  });
});

describe("Registration correction sheet — applying to records", () => {
  it("Order REG-592398126: London GB 'LO' → no state, rest from the TSV", () => {
    const order: Record<string, unknown> = {
      External_ID_4D__c: "REG-592398126",
      BillingStreet: "133-137 Fetter Lane",
      BillingCity: "London",
      BillingCountryCode: "GB",
      BillingStateCode: "LO",
      BillingPostalCode: "EC4A1BF",
    };
    const applied = applyAddressCorrection(
      order,
      { country: "GB", state: "", city: "London", postalCode: "EC4A1BF" },
      ORDER_ADDRESS_FIELDS,
    );
    expect(order).toEqual({
      External_ID_4D__c: "REG-592398126",
      BillingStreet: "133-137 Fetter Lane",
      BillingCity: "London",
      BillingCountryCode: "GB",
      BillingPostalCode: "EC4A1BF",
    });
    expect(applied).toEqual({
      country: false,
      state: true,
      city: false,
      postalCode: false,
    });
  });

  it("keeps the TSV postal code and street when Excel damaged them", () => {
    const order: Record<string, unknown> = {
      BillingStreet: "1-6-1",
      BillingCity: "Great Barrington",
      BillingCountryCode: "AD",
      BillingStateCode: "MA",
      BillingPostalCode: "01230",
    };
    applyAddressCorrection(
      order,
      {
        country: "US",
        state: "MA",
        city: "Great Barrington",
        postalCode: "1230",
      },
      ORDER_ADDRESS_FIELDS,
    );
    expect(order).toMatchObject({
      BillingStreet: "1-6-1",
      BillingCountryCode: "US",
      BillingStateCode: "MA",
      BillingPostalCode: "01230",
    });
  });

  it("applies the intended city / postal code fixes (Ljubljana swap)", () => {
    const card: Record<string, unknown> = {
      PaymentMethodCity: "1133",
      PaymentMethodPostalCode: "Ljubljana",
      PaymentMethodCountryCode: "SI",
      PaymentMethodStateCode: "LJ",
    };
    applyAddressCorrection(
      card,
      { country: "SI", state: "", city: "Ljubljana", postalCode: "1133" },
      CARD_ADDRESS_FIELDS,
    );
    expect(card).toEqual({
      PaymentMethodCity: "Ljubljana",
      PaymentMethodPostalCode: "1133",
      PaymentMethodCountryCode: "SI",
    });
  });

  it("correction mode sends only the sheet's registrations; otherwise corrects and keeps all", () => {
    const corrections = {
      orders: new Map([["REG-2", { country: "CN", state: "" }]]),
      cards: new Map([["REG-2", { country: "CN", state: "" }]]),
    };
    const make = () => ({
      cards: [
        {
          External_ID_4D__c: "REG-1",
          PaymentMethodCountryCode: "US",
          PaymentMethodStateCode: "CA",
        },
        {
          External_ID_4D__c: "REG-2",
          PaymentMethodCountryCode: "HK",
          PaymentMethodStateCode: "HO",
        },
      ],
      orders: [
        {
          External_ID_4D__c: "REG-1",
          BillingCountryCode: "US",
          BillingStateCode: "CA",
        },
        {
          External_ID_4D__c: "REG-2",
          BillingCountryCode: "HK",
          BillingStateCode: "HO",
        },
      ],
    });
    const a = make();
    const only = applyRegistrationCorrections(
      a.cards,
      a.orders,
      corrections,
      true,
    );
    expect(only.orders).toEqual([
      { External_ID_4D__c: "REG-2", BillingCountryCode: "CN" },
    ]);
    expect(only.cards).toEqual([
      { External_ID_4D__c: "REG-2", PaymentMethodCountryCode: "CN" },
    ]);
    expect(only.stats).toMatchObject({
      ordersDropped: 1,
      cardsDropped: 1,
      ordersCorrected: 1,
      cardsCorrected: 1,
    });

    const b = make();
    const all = applyRegistrationCorrections(
      b.cards,
      b.orders,
      corrections,
      false,
    );
    expect(all.orders).toHaveLength(2);
    expect(all.orders[0]).toEqual({
      External_ID_4D__c: "REG-1",
      BillingCountryCode: "US",
      BillingStateCode: "CA",
    });
    expect(all.orders[1]).toEqual({
      External_ID_4D__c: "REG-2",
      BillingCountryCode: "CN",
    });
  });
});
