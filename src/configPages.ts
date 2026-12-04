import { configPage, configVar } from "@prismatic-io/spectral";
import { googleDriveOauth2 } from "./manifests/google-drive/connections/oauth2";
import { salesforceOauth2 } from "./manifests/salesforce/connections/oauth2";

export const configPages = {
  Connections: configPage({
    tagline: "Authenticate with Google Drive and Salesforce",
    elements: {
      "Google Drive Connection": googleDriveOauth2("google-drive-connection", {
        clientId: {
          value: "",
          permissionAndVisibilityType: "organization",
          visibleToOrgDeployer: true,
        },
        clientSecret: {
          value: "",
          permissionAndVisibilityType: "organization",
          visibleToOrgDeployer: true,
        },
      }),
      "Salesforce Connection": salesforceOauth2("salesforce-connection", {
        clientId: {
          permissionAndVisibilityType: "organization",
          visibleToOrgDeployer: true,
          value: "",
        },
        clientSecret: {
          value: "",
          permissionAndVisibilityType: "organization",
          visibleToOrgDeployer: true,
        },
        tokenUrl: {
          value: "",
          permissionAndVisibilityType: "organization",
          visibleToOrgDeployer: true,
        },
        authorizeUrl: {
          value: "",
          permissionAndVisibilityType: "organization",
          visibleToOrgDeployer: true,
        },
        revokeUrl: {
          value: "",
          permissionAndVisibilityType: "organization",
          visibleToOrgDeployer: true,
        },
      }),
    },
  }),

  "Quarter & Department Configuration": configPage({
    tagline:
      "Identify the Google Sheets that contain quarter and department records",
    elements: {
      "Quarter File ID": configVar({
        stableKey: "b2c3d4e5-2222-4b2c-9d3e-bbccdd002222",
        dataType: "string",
        description:
          "Google Drive file ID of the Google Sheet that contains quarter/academic term records.",
      }),
      "Quarter Before 2013 File ID": configVar({
        stableKey: "ffa273e0-57a3-4b2b-951e-7c9a9ecbbe7c",
        dataType: "string",
        description:
          "Google Drive file ID of the Excel workbook (or Google Sheet) with the " +
          "pre-2013 quarter abbreviations and class start and end dates. Used by " +
          "the Quarter Import Before 2013 flow.",
      }),
      "Department File ID": configVar({
        stableKey: "a1b2c3d4-1111-4a1b-8c2d-aabbcc001111",
        dataType: "string",
        description:
          "Google Drive file ID of the Google Sheet that contains department records.",
      }),
    },
  }),

  "Student, Instructor & Associate Configuration": configPage({
    tagline:
      "Identify the Google Drive files that contain student, instructor, and associate records",
    elements: {
      "Student File ID": configVar({
        stableKey: "c3d4e5f6-3333-4c7d-0e1f-ccddee001122",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains student records.",
      }),
      "Student Correction Enabled": configVar({
        stableKey: "sc001122-3344-4556-7788-aabbccddeeff",
        dataType: "boolean",
        default: "false",
        description:
          "When true, Student Import only processes records found in the Correction Sheet and applies address overrides. Set to false to process all student records normally.",
      }),
      "Instructor File ID": configVar({
        stableKey: "d4e5f6a7-4444-4d8e-1f2a-ddeeff112233",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains instructor records.",
      }),
      "Instructor Correction Enabled": configVar({
        stableKey: "ic001122-3344-4556-7788-aabbccddeeff",
        dataType: "boolean",
        default: "false",
        description:
          "When true, Instructor Import only processes records found in the Correction Sheet and applies address overrides. Set to false to process all instructor records normally.",
      }),
      "Associate File ID": configVar({
        stableKey: "f6a7b8c9-6666-4f9f-3c4d-ffee11334455",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains associate records.",
      }),
      "Associate Correction Enabled": configVar({
        stableKey: "ac001122-3344-4556-7788-aabbccddeeff",
        dataType: "boolean",
        default: "false",
        description:
          "When true, Associate Import only processes records found in the Correction Sheet and applies address overrides. Set to false to process all associate records normally.",
      }),
      "Student/Instructor/Associate Correction Sheet ID": configVar({
        stableKey: "b6c7d8e9-f0a1-4b2c-9d3e-f4a5b6c7d8e9",
        dataType: "string",
        default: "",
        description:
          "Google Sheets spreadsheet ID of the correction sheet used by Student, Instructor, and Associate Import when their correction mode is enabled. Leave blank when no correction is running. Must contain a 'Student', 'Instructor', and/or 'Associate' tab with an 'ID' column plus columns for each corrected field. Course corrections use the separate Course Correction Sheet ID on the Course Configuration page.",
      }),
      "Email Masking Suffix .uat": configVar({
        stableKey: "ems00112-2334-4556-7788-aabbccddeeff",
        dataType: "boolean",
        default: "false",
        description:
          "When true, Student, Instructor, and Associate Import append \".uat\" to every imported email address, so this org never receives a real, deliverable email. Set to false in production. Safe to re-run — an address that already ends with \".uat\" is not double-suffixed.",
      }),
    },
  }),

  "Unit Rule & Tuition Rule Configuration": configPage({
    tagline:
      "Identify the Google Drive files that contain unit rule and tuition rule records",
    elements: {
      "Unit Rule File ID": configVar({
        stableKey: "b7c8d9e0-f1a2-4b3c-5d6e-7f8a9b0c1d2e",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains unit rule records.",
      }),
      "Tuition Rule File ID": configVar({
        stableKey: "a9b8c7d6-e5f4-4a3b-2c1d-0e9f8a7b6c5d",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains tuition rule records.",
      }),
    },
  }),

  "Course Configuration": configPage({
    tagline:
      "Identify the Google Drive files for course records and everything tied to a course offering (staff detail, other costs, timecards, coursework, and textbooks)",
    elements: {
      "Course File ID": configVar({
        stableKey: "d7e8f9a0-7777-4d0e-4f5a-00112233aabb",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains course records.",
      }),
      "Course Correction Enabled": configVar({
        stableKey: "7d2c4e1a-5b6f-4a8e-9c3d-2e1f0a9b8c7d",
        dataType: "boolean",
        default: "false",
        description:
          "When true, Course Import - All only processes course IDs found in the Course Correction Sheet and uses that sheet's start and end dates for the CourseOffering. Every other field still comes from the course TSV. Set to false to process all course records normally.",
      }),
      "Course Correction Sheet ID": configVar({
        stableKey: "df025f96-aeb7-4540-94f3-0606654a0833",
        dataType: "string",
        default: "",
        description:
          "Google Sheets spreadsheet ID of the course correction sheet. Used only when Course Correction Enabled is true; leave blank otherwise. The first tab is read. It needs an 'ID' column matching the course TSV ID, plus 'Start_Date'/'End_Date' (or 'StartDate'/'EndDate') columns in M/D/YYYY or YYYY-MM-DD format. Other columns are ignored.",
      }),
      "Price Books": configVar({
        stableKey: "6c25b598-4261-443e-afba-13daae458287",
        dataType: "string",
        default: "Standard Price Book,StanfordContinuingStudies Price Book",
        description:
          "Comma-separated Pricebook2 names, shared by the purchase and registration flows. Purchase Inventory Import adds every inventory Product to these books with List Price = Unit_Price. Purchase and Registration Orders and their line items use the custom book (Standard only when no custom book is listed). Course Products and their price book entries are created by Salesforce org automation from each Course Offering, not by the course import flows. The Standard Price Book is always included, even if it is not listed, because Salesforce needs a Standard entry before a custom one. List at most one custom price book. Every listed book must exist and be active, or the run stops before writing anything.",
      }),
      "Course Instructor File ID": configVar({
        stableKey: "c8d9e0f1-8888-4c1d-5e6f-11223344ccdd",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV junction table linking Course_ID to Instructor_ID.",
      }),
      "Course Department File ID": configVar({
        stableKey: "f1a2b3c4-9999-4f2e-6a7b-22334455ddee",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV junction table linking Course_ID to Department_ID (Course_Department.txt).",
      }),
      "Course Submission File ID": configVar({
        stableKey: "e2f3a4b5-ccdd-4e5f-7a8b-33445566eeff",
        dataType: "string",
        description:
          "Google Drive file ID of the Course_Submission TSV containing Occurrences, Hours_Per_Occurrence, Total_Hours, Tuition_Adjustment, Tuition_Adjustment_Note, and Async_Hours fields.",
      }),
      "Course Associate File ID": configVar({
        stableKey: "f3a4b5c6-ddee-4f6a-8b9c-445566778899",
        dataType: "string",
        description:
          "Google Drive file ID of the Course_Associate TSV (junction table linking Associate_ID to Course_RecID). Used by the Course Associate Staff Detail flow.",
      }),
      "Course Other Cost File ID": configVar({
        stableKey: "e4f5a6b7-ffee-4e7b-9c0d-556677889900",
        dataType: "string",
        description:
          "Google Drive file ID of the Course_Other_Cost TSV containing expense records (ID, Course_RecID, Cost, Description).",
      }),
      "Coursework File ID": configVar({
        stableKey: "cw001122-3344-4556-7788-99aabbccddff",
        dataType: "string",
        description:
          "Google Drive file ID of the Coursework TSV. " +
          "Only rows where Syllabus = True within the 2-year quarter window are migrated.",
      }),
      "Timecard File ID": configVar({
        stableKey: "f5a6b7c8-0011-4f8c-0d1e-667788990011",
        dataType: "string",
        description:
          "Google Drive file ID of the Timecard TSV containing Course_Offering_Staff_Time_Card__c records.",
      }),
      "Textbook File ID": configVar({
        stableKey: "tb001122-3344-4556-7788-aabbccddeeff",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Textbook records. " +
          "Migrates Textbook__c (deduplicated by ISBN) and Textbook_Association__c records " +
          "for courses within the 2-year window (ANCHOR_QUARTER wi25).",
      }),
    },
  }),

  "Enrollment Configuration": configPage({
    tagline:
      "Identify the Google Drive files that contain enrollment and enrollment waiver records",
    elements: {
      "Enrollment File ID": configVar({
        stableKey: "en001122-3344-4556-7788-aabbccddeeff",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Enrollment records. " +
          "Must run after Student, Course, and Registration flows. Also read by Registration Item Import, " +
          "which creates one OrderItem per enrollment on the Draft registration Orders.",
      }),
      "Enrollment Waiver File ID": configVar({
        stableKey: "ew001122-3344-4556-7788-99aabbccddee",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Enrollment_Waiver records.",
      }),
      "Waiver Reference File ID": configVar({
        stableKey: "wr001122-3344-4556-7788-99aabbccddee",
        dataType: "string",
        default: "",
        description:
          "Google Drive file ID of the tab-delimited Waiver reference table (columns: ID, Name). " +
          "Used to denormalise waiver names onto Historical_Waiver__c. The Waiver source table is not migrated.",
      }),
    },
  }),

  "Certificate Configuration": configPage({
    tagline:
      "Identify the Google Drive files for certificate program, certificate course, and student certificate records",
    elements: {
      "Certificate Program File ID": configVar({
        stableKey: "cp001122-3344-4556-7788-aabbccddeeff",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Certificate_Program records. " +
          "Migrates LearningProgram records.",
      }),
      "Certificate Course File ID": configVar({
        stableKey: "cc001122-3344-4556-7788-aabbccddeeff",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Certificate_Course records. " +
          "Migrates LearningProgramPlanRequirement records, linking a LearningProgram " +
          "(via Certificate_ID) to a LearningCourse (via Course_Code). Must run after " +
          "the Certificate Program and Course flows.",
      }),
      "Student Certificate File ID": configVar({
        stableKey: "532243e5-6a63-482c-ae81-0776110f6f77",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Student_Certificate records. " +
          "Migrates LearnerProgram and PersonAcademicCredential records. Only rows " +
          "whose Deadline_Quarter falls in the 2-year window (ANCHOR_QUARTER wi25) " +
          "are migrated. Must run after the Student and Certificate Program flows.",
      }),
    },
  }),

  "Additional Configuration": configPage({
    tagline:
      "Identify the Google Drive files for transcript request, registration, alert, and account login records, plus the failed-records output folder",
    elements: {
      "Transcript Request File ID": configVar({
        stableKey: "tr001122-3344-4556-7788-aabbccddeeff",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Transcript_Request records. " +
          "Only rows with Request_Date >= 2024-07-07 (2-year window) are migrated.",
      }),
      "Registration File ID": configVar({
        stableKey: "rg001122-3344-4556-7788-aabbccddeeff",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Registration records. " +
          "Migrates CardPaymentMethod, Order (Draft, with the order price book), and PaymentGroup records (Payments come from Payments Import). " +
          "Must run after the Student flow and the Course imports.",
      }),
      "Activate Registration Orders": configVar({
        stableKey: "ract2026-1102-4c02-8c20-1b2c3d4e5f12",
        dataType: "boolean",
        default: "false",
        description:
          "Round 2 of Registration Import. Leave false for the first run (Orders are " +
          "created Draft), run Registration Item Import (it uses Enrollment File ID), " +
          "then set true and run Registration Import again: every Draft registration " +
          "Order with at least one line item is changed to Activated. Orders without " +
          "line items stay Draft.",
      }),
      "Registration Correction Sheet ID": configVar({
        stableKey: "rcor2026-1202-4c10-8c20-1b2c3d4e5f20",
        dataType: "string",
        default: "",
        description:
          "Google Sheets spreadsheet ID of the CSP registration address corrections, used only when " +
          "Registration Correction Enabled is true. Needs an 'Order Error Rows' and a 'Card Payment " +
          "Method Error Rows' tab, keyed by External_ID_4D__c, with 'New Target - …' Country and State " +
          "columns. Country and State come from the sheet, City and Postal Code only where the sheet " +
          "really changed them; Street and everything else stay from the TSV. Leave blank when no " +
          "correction is running.",
      }),
      "Registration Correction Enabled": configVar({
        stableKey: "rcen2026-1202-4c11-8c20-1b2c3d4e5f21",
        dataType: "boolean",
        default: "false",
        description:
          "When true, Registration Import only processes the registrations listed in the Registration " +
          "Correction Sheet and applies its address corrections (needs the sheet ID). Set to false to " +
          "process all registration records normally, with the TSV addresses.",
      }),
      "Registration Fee Product": configVar({
        stableKey: "rfee2026-1105-4c03-8c20-1b2c3d4e5f13",
        dataType: "string",
        default: "Registration Fee",
        description:
          "Product2.Name of the registration fee product. Round 1 of Registration " +
          "Import adds one OrderItem (REG-FEE-{Registration ID}, UnitPrice = Reg_Fee) to each " +
          "Draft registration Order with a non-zero fee. The product needs an active " +
          "PricebookEntry in the order price book (first custom book in Price Books).",
      }),
      "STAP Product": configVar({
        stableKey: "rstp2026-1109-4c04-8c20-1b2c3d4e5f14",
        dataType: "string",
        default: "STAP",
        description:
          "Product2.Name of the STAP benefit product. Round 1 of Registration Import adds one " +
          "OrderItem (REG-STAP-{Registration ID}, UnitPrice = Discount_Amt as signed in the file, e.g. " +
          "-415, or +610 on a drop) to each Draft Order whose discount type is STAP Benefit. Needs an " +
          "active PricebookEntry in the order price book.",
      }),
      "Registration Adjustment Product": configVar({
        stableKey: "radj2026-1111-4c06-8c20-1b2c3d4e5f16",
        dataType: "string",
        default: "Adjustment",
        description:
          "Product2.Name of the registration adjustment product. Round 1 of Registration Import adds one " +
          "OrderItem (REG-ADJ-{Registration ID}, UnitPrice = Adjustment as signed in the file, e.g. -575 on a " +
          "waived registration) to each Draft Order with a non-zero Adjustment, so the Order total matches what " +
          "the student owed. Needs an active PricebookEntry in the order price book.",
      }),
      "Course Additional Fee Product": configVar({
        stableKey: "rcfe2026-1115-4c07-8c20-1b2c3d4e5f17",
        dataType: "string",
        default: "Course Additional Fees",
        description:
          "Product2.Name of the general course fee product (decided 2026-11-13). Registration Item Import adds " +
          "one OrderItem (ENR-FEE-{Enrollment ID}, UnitPrice = Fee, Quantity 1) beside each course line whose " +
          "enrollment has Fee > 0, e.g. 15 for ART 132. The product's own price is not used. Needs an active " +
          "PricebookEntry in the order price book; without one, no fee lines are created and the fee stays " +
          "inside the discount adjustment.",
      }),
      "Course Drop Product": configVar({
        stableKey: "rdrp2026-1109-4c05-8c20-1b2c3d4e5f15",
        dataType: "string",
        default: "Course Drop",
        description:
          "Product2.Name used for a drop line when the prior registration does not have exactly one " +
          "matching course line. Round 2 of Registration Import adds REG-DROP-{Registration ID} " +
          "(UnitPrice = Courses_Subtotal) to drop Orders with no enrollment line, before activating them. " +
          "Needs an active PricebookEntry in the order price book.",
      }),
      "Purchase Inventory File ID": configVar({
        stableKey: "pinv2026-1014-4b01-8c20-1b2c3d4e5f01",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Purchase Inventory records. " +
          "Migrates Product2 and PricebookEntry records (one entry per product in " +
          "each price book listed in Price Books on the Course Configuration page). " +
          "Must run before Purchase Item Import.",
      }),
      "Purchase File ID": configVar({
        stableKey: "purc2026-1014-4b02-8c20-1b2c3d4e5f02",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Purchase records. " +
          "Migrates CardPaymentMethod, Order and PaymentGroup records (Payments come from Payments Import) " +
          "(External IDs prefixed PUR-). Must run after Student flow.",
      }),
      "Activate Purchase Orders": configVar({
        stableKey: "pact2026-1031-4b06-8c20-1b2c3d4e5f06",
        dataType: "boolean",
        default: "false",
        description:
          "Round 2 of Purchase Import. Leave false for the first run (Orders are " +
          "created Draft), run Purchase Item Import, then set true and run Purchase " +
          "Import again: every Draft purchase Order with at least one line item is " +
          "changed to Activated. Orders without line items stay Draft.",
      }),
      "Purchase Item File ID": configVar({
        stableKey: "pitm2026-1014-4b03-8c20-1b2c3d4e5f03",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Purchase Item records. " +
          "Migrates OrderItem records. Must run after Purchase Inventory Import and Purchase Import.",
      }),
      "Payments File ID": configVar({
        stableKey: "pays2026-1014-4b04-8c20-1b2c3d4e5f04",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Payments records. " +
          "Migrates Payment and Refund records (External IDs prefixed PAY-). " +
          "Must run after Student and Registration Import.",
      }),
      "Process Payments": configVar({
        stableKey: "ppro2026-1119-4c05-8c20-1b2c3d4e5f19",
        dataType: "boolean",
        default: "false",
        description:
          "Round 2 of Payments Import. Leave false for the first run: Payments and " +
          "Refunds are loaded as Draft (Draft records can still be deleted and " +
          "reloaded). After checking them, set true and run Payments Import again: " +
          "every Draft PAY- Payment and Refund is changed to Processed. Processed " +
          "records cannot be deleted or changed back to Draft.",
      }),
      "Alert File ID": configVar({
        stableKey: "al001122-3344-4556-7788-aabbccddeeff",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Alert records. " +
          "Only rows with Created_Date >= 2024-03-29 (2-year window, " +
          "anchored to the latest Created_Date in the source data, not the " +
          "run date) are migrated. Migrates RecordAlert records; " +
          "ParentId/WhatId resolve to a PersonAccount's Account/" +
          "PersonContactId via Student_ID, Associate_ID, or Instructor_ID, " +
          "so Student/Associate/Instructor flows must run first. " +
          "Course_RecID resolves to a CourseOffering/LearningCourse lookup " +
          "via the 'Course File ID' config var (Course Configuration page), " +
          "so the Course flow must " +
          "also run first.",
      }),
      "Account Login File ID": configVar({
        stableKey: "9e8d7c6b-5a4f-4b3c-8d2e-1f0a9b8c7d6e",
        dataType: "string",
        description:
          "Google Drive file ID of the TSV that contains Account Login records. " +
          "Must run after Student Import — each row is matched to its Account via Student_ID. " +
          "Only students with a Status = Enrolled row in the Enrollment file " +
          "(Enrollment File ID, Enrollment Configuration page) get a User.",
      }),
      "Account Login Profile Name": configVar({
        stableKey: "2b4c6d8e-0a1f-4c3e-9b5d-7e8f0a1b2c3d",
        dataType: "string",
        default: "Student_Profile",
        description:
          "Exact Name of the Salesforce Profile assigned to every new Account Login " +
          "User. Must match an existing Profile in this org exactly (case-sensitive) — " +
          "the flow throws if no Profile with this Name is found.",
      }),
      "Account Login Permission Sets": configVar({
        stableKey: "6f1a3c5e-7b9d-4e2f-8a0c-1d3e5f7a9b0c",
        dataType: "string",
        default: "Buyer, CSP Stap API Access, CSP Student Education Cloud PS",
        description:
          "Comma-separated permission sets assigned to every User the Account Login " +
          "import creates or updates. Each entry can be the API Name or the Label " +
          "(Label must be unique). Existing assignments are skipped. The flow throws " +
          "before creating Users if any entry is not found.",
      }),
      "Failed Records Folder ID": configVar({
        stableKey: "e5f6a7b8-5555-4e8f-3b4c-eeff00223344",
        dataType: "string",
        description:
          "Google Drive folder ID where failed-record CSV reports will be uploaded after each execution.",
      }),
    },
  }),
};
