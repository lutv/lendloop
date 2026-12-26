import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import {
  buildOverdueIdempotencyKey,
  canDecideLoan,
  canDeleteTool,
  canMarkLoanReturned,
  canMarkReturned,
  canTransitionLoanDecision,
  canUpdateTool,
  doDateRangesOverlap,
  hasOverlappingLoan,
  isAdmin,
  isDuplicateIdempotencyKey,
  isOverdueLoan,
  isValidIsoDate,
  resolveSyncedRole,
  validateBorrowDates,
  type LoanStatus,
} from "../convex/lib/domain.ts";
import {
  sha256Hex,
  signHmacSha256Hex,
  timingSafeEqualHex,
  timingSafeEqualStrings,
  verifyHmacSha256Hex,
} from "../convex/lib/hmac.ts";

describe("RBAC & authorization guards", () => {
  it("distinguishes admin from regular user", () => {
    assert.equal(isAdmin({ actorRole: "admin" }), true);
    assert.equal(isAdmin({ actorRole: "user" }), false);
    assert.equal(isAdmin({ actorRole: undefined }), false);
    assert.equal(isAdmin({ actorRole: null }), false);
  });

  it("allows tool deletion only for owner or admin", () => {
    assert.equal(
      canDeleteTool({ actorClerkId: "u1", actorRole: "user", ownerClerkId: "u1" }),
      true
    );
    assert.equal(
      canDeleteTool({ actorClerkId: "u2", actorRole: "user", ownerClerkId: "u1" }),
      false
    );
    assert.equal(
      canDeleteTool({ actorClerkId: "u2", actorRole: "admin", ownerClerkId: "u1" }),
      true
    );
    assert.equal(
      canDeleteTool({ actorClerkId: "", actorRole: "user", ownerClerkId: "" }),
      false
    );
  });

  it("restricts tool updates and loan decisions to owner/lender only", () => {
    assert.equal(canUpdateTool({ actorClerkId: "owner_1", ownerClerkId: "owner_1" }), true);
    assert.equal(canUpdateTool({ actorClerkId: "other_1", ownerClerkId: "owner_1" }), false);
    assert.equal(canUpdateTool({ actorClerkId: "", ownerClerkId: "" }), false);

    assert.equal(canDecideLoan({ actorClerkId: "lender_1", lenderClerkId: "lender_1" }), true);
    assert.equal(canDecideLoan({ actorClerkId: "borrower_1", lenderClerkId: "lender_1" }), false);
    assert.equal(canDecideLoan({ actorClerkId: "", lenderClerkId: "" }), false);
  });

  it("allows marking a loan returned only for lender or admin", () => {
    assert.equal(
      canMarkLoanReturned({ actorClerkId: "lender_1", actorRole: "user", lenderClerkId: "lender_1" }),
      true
    );
    assert.equal(
      canMarkLoanReturned({ actorClerkId: "admin_1", actorRole: "admin", lenderClerkId: "lender_1" }),
      true
    );
    assert.equal(
      canMarkLoanReturned({ actorClerkId: "borrower_1", actorRole: "user", lenderClerkId: "lender_1" }),
      false
    );
  });

  it("resolves synced role solely from trusted JWT claim or allowlist", () => {
    assert.equal(
      resolveSyncedRole({ clerkId: "user_1", claimRole: "admin" }),
      "admin"
    );
    assert.equal(
      resolveSyncedRole({
        clerkId: "user_2",
        claimRole: "user",
        adminAllowlistEnv: "user_a, user_2 , user_b",
      }),
      "admin"
    );
    assert.equal(
      resolveSyncedRole({
        clerkId: "user_3",
        claimRole: "superadmin",
        adminAllowlistEnv: "user_a, user_2",
      }),
      "user"
    );
    assert.equal(
      resolveSyncedRole({
        clerkId: "user_2",
        claimRole: undefined,
        adminAllowlistEnv: "",
      }),
      "user"
    );
    assert.equal(
      resolveSyncedRole({
        clerkId: "",
        claimRole: undefined,
        adminAllowlistEnv: "user_a,,user_b",
      }),
      "user"
    );
  });
});

describe("Date validation, overlap detection & loan state machine", () => {
  it("validates real ISO calendar dates strictly", () => {
    assert.equal(isValidIsoDate("2026-12-26"), true);
    assert.equal(isValidIsoDate("2024-02-29"), true);
    assert.equal(isValidIsoDate("2026-02-29"), false);
    assert.equal(isValidIsoDate("2026-02-30"), false);
    assert.equal(isValidIsoDate("2026-04-31"), false);
    assert.equal(isValidIsoDate("2026-13-01"), false);
    assert.equal(isValidIsoDate("26-12-26"), false);
    assert.equal(isValidIsoDate("2026-12-26T00:00:00Z"), false);
    assert.equal(isValidIsoDate(""), false);
  });

  it("validates borrow date ranges against todayIso", () => {
    const today = "2026-12-26";
    assert.deepEqual(validateBorrowDates("2026-12-26", "2026-12-26", today), { ok: true });
    assert.deepEqual(validateBorrowDates("2026-12-27", "2027-01-03", today), { ok: true });

    assert.equal(validateBorrowDates("2026-02-30", "2026-03-02", today).ok, false);
    assert.equal(validateBorrowDates("2026-12-26", "2026-02-30", today).ok, false);
    assert.equal(validateBorrowDates("2026-12-25", "2026-12-28", today).ok, false);
    assert.equal(validateBorrowDates("2026-12-30", "2026-12-28", today).ok, false);
    assert.equal(validateBorrowDates("not-a-date", "2026-12-28", today).ok, false);
  });

  it("detects inclusive date range overlaps and ignores inactive statuses", () => {
    assert.equal(doDateRangesOverlap("2026-12-10", "2026-12-15", "2026-12-15", "2026-12-20"), true);
    assert.equal(doDateRangesOverlap("2026-12-10", "2026-12-15", "2026-12-12", "2026-12-14"), true);
    assert.equal(doDateRangesOverlap("2026-12-10", "2026-12-15", "2026-12-16", "2026-12-20"), false);

    const loans: Array<{ _id: string; status: LoanStatus; startDate: string; endDate: string }> = [
      { _id: "l1", status: "approved", startDate: "2026-12-10", endDate: "2026-12-15" },
      { _id: "l2", status: "returned", startDate: "2026-12-20", endDate: "2026-12-25" },
      { _id: "l3", status: "declined", startDate: "2026-12-20", endDate: "2026-12-25" },
      { _id: "l4", status: "pending", startDate: "2026-12-20", endDate: "2026-12-25" },
      { _id: "l5", status: "active", startDate: "2027-01-01", endDate: "2027-01-05" },
      { _id: "l6", status: "overdue", startDate: "2026-12-01", endDate: "2026-12-05" },
    ];

    assert.equal(hasOverlappingLoan(loans, "2026-12-15", "2026-12-18"), true);
    assert.equal(hasOverlappingLoan(loans, "2026-12-16", "2026-12-19"), false);
    assert.equal(hasOverlappingLoan(loans, "2026-12-20", "2026-12-25"), false);
    assert.equal(hasOverlappingLoan(loans, "2027-01-03", "2027-01-04"), true);
    assert.equal(hasOverlappingLoan(loans, "2026-12-04", "2026-12-06"), true);
    assert.equal(hasOverlappingLoan(loans, "2026-12-10", "2026-12-15", "l1"), false);
  });

  it("enforces valid loan state machine transitions and overdue detection", () => {
    assert.equal(canTransitionLoanDecision("pending", "approved"), true);
    assert.equal(canTransitionLoanDecision("pending", "declined"), true);
    assert.equal(canTransitionLoanDecision("approved", "declined"), false);
    assert.equal(canTransitionLoanDecision("declined", "approved"), false);
    assert.equal(canTransitionLoanDecision("returned", "approved"), false);
    assert.equal(canTransitionLoanDecision("overdue", "declined"), false);

    assert.equal(canMarkReturned("approved"), true);
    assert.equal(canMarkReturned("active"), true);
    assert.equal(canMarkReturned("overdue"), true);
    assert.equal(canMarkReturned("pending"), false);
    assert.equal(canMarkReturned("declined"), false);
    assert.equal(canMarkReturned("returned"), false);

    const today = "2026-12-26";
    assert.equal(isOverdueLoan({ status: "approved", endDate: "2026-12-25" }, today), true);
    assert.equal(isOverdueLoan({ status: "active", endDate: "2026-12-25" }, today), true);
    assert.equal(isOverdueLoan({ status: "overdue", endDate: "2026-12-20" }, today), true);
    assert.equal(isOverdueLoan({ status: "approved", endDate: "2026-12-26" }, today), false);
    assert.equal(isOverdueLoan({ status: "returned", endDate: "2026-12-01" }, today), false);
    assert.equal(isOverdueLoan({ status: "pending", endDate: "2026-12-01" }, today), false);
    assert.equal(isOverdueLoan({ status: "declined", endDate: "2026-12-01" }, today), false);
    assert.equal(isOverdueLoan({ status: "active", endDate: "2026-02-30" }, today), false);
  });
});

describe("Web Crypto HMAC-SHA256 & constant-time comparisons", () => {
  it("matches Node crypto HMAC-SHA256 and SHA-256 digests", async () => {
    const secret = "test-shared-secret-value";
    const body = JSON.stringify({ loanId: "loan_123", idempotencyKey: "overdue-loan_123-2026-12-26" });

    const expectedHmac = createHmac("sha256", secret).update(body).digest("hex");
    const actualHmac = await signHmacSha256Hex(secret, body);
    assert.equal(actualHmac, expectedHmac);

    const expectedSha = createHash("sha256").update(body).digest("hex");
    const actualSha = await sha256Hex(body);
    assert.equal(actualSha, expectedSha);
  });

  it("verifies valid signatures and rejects tampered, wrong-secret, missing, or malformed ones", async () => {
    const secret = "super-secret-key";
    const body = '{"loanId":"abc","status":"overdue"}';
    const sig = await signHmacSha256Hex(secret, body);

    assert.equal(await verifyHmacSha256Hex(secret, body, sig), true);
    assert.equal(await verifyHmacSha256Hex(secret, body, sig.toUpperCase()), true);
    assert.equal(await verifyHmacSha256Hex(secret, '{"loanId":"xyz","status":"overdue"}', sig), false);
    assert.equal(await verifyHmacSha256Hex("wrong-secret", body, sig), false);
    assert.equal(await verifyHmacSha256Hex(secret, body, null), false);
    assert.equal(await verifyHmacSha256Hex(secret, body, ""), false);
    assert.equal(await verifyHmacSha256Hex(secret, body, "not-valid-hex!"), false);
    assert.equal(await verifyHmacSha256Hex(secret, body, sig.slice(0, 62)), false);
    assert.equal(await verifyHmacSha256Hex("", body, sig), false);
  });

  it("rejects empty, odd-length, non-hex, and mismatched-length values in timingSafeEqualHex", () => {
    assert.equal(timingSafeEqualHex("abcd", "abcd"), true);
    assert.equal(timingSafeEqualHex("abcd", "ABCD"), true);
    assert.equal(timingSafeEqualHex("abcd", "abce"), false);
    assert.equal(timingSafeEqualHex("abcd", "ab"), false);
    assert.equal(timingSafeEqualHex("abc", "abc"), false);
    assert.equal(timingSafeEqualHex("zzzz", "zzzz"), false);
    assert.equal(timingSafeEqualHex("", ""), false);
  });

  it("compares Bearer tokens in constant time with timingSafeEqualStrings", () => {
    assert.equal(timingSafeEqualStrings("token-12345", "token-12345"), true);
    assert.equal(timingSafeEqualStrings("token-12345", "token-12346"), false);
    assert.equal(timingSafeEqualStrings("token-12345", "token-1234"), false);
    assert.equal(timingSafeEqualStrings("token-12345", "token-123456"), false);
    assert.equal(timingSafeEqualStrings("", ""), false);
    assert.equal(timingSafeEqualStrings("", "secret"), false);
    assert.equal(timingSafeEqualStrings("secret", ""), false);
  });

  it("rejects empty secret in signHmacSha256Hex", async () => {
    await assert.rejects(() => signHmacSha256Hex("", "payload"));
  });
});

describe("Idempotency helpers", () => {
  it("builds deterministic overdue idempotency keys and detects duplicates", () => {
    const key1 = buildOverdueIdempotencyKey("loan_42", "2026-12-26");
    const key2 = buildOverdueIdempotencyKey("loan_42", "2026-12-26");
    const nextDayKey = buildOverdueIdempotencyKey("loan_42", "2026-12-27");

    assert.equal(key1, "overdue-loan_42-2026-12-26");
    assert.equal(key1, key2);
    assert.notEqual(key1, nextDayKey);

    const seen = new Set<string>([key1]);
    assert.equal(isDuplicateIdempotencyKey(seen, key2), true);
    assert.equal(isDuplicateIdempotencyKey(seen, nextDayKey), false);
    assert.equal(isDuplicateIdempotencyKey(seen, "overdue-loan_99-2026-12-26"), false);
  });
});
