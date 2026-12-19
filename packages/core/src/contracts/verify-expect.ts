import { CaatingaError, CaatingaErrorCode } from "../errors/CaatingaError.js";
import { ExpectMatcherSchema } from "../config/config.schema.js";
import type { ExpectMatcher, ExpectSpec } from "../config/config.schema.js";

export type VerifyExpectResult = {
  ok: true;
  actual: string;
};

export type VerifyExpectFailure = {
  ok: false;
  actual: string;
  expectedDescription: string;
};

export type VerifyExpectOutcome = VerifyExpectResult | VerifyExpectFailure;

/** Derived from the schema so `ExpectMatcherSchema` stays the single source of truth. */
const EXPECT_MATCHERS: readonly ExpectMatcher[] = ExpectMatcherSchema.options;

function describeExpectSpec(spec: ExpectSpec): string {
  if (typeof spec === "string") {
    return `"${spec}"`;
  }

  if (spec.value !== undefined) {
    return `${spec.matcher}(${JSON.stringify(spec.value)})`;
  }

  return spec.matcher;
}

function tryParseJson(value: string): unknown | undefined {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/**
 * Stellar CLI prints a string-like return value (an `Address`, a `String`, a `Symbol`, a
 * 128-bit integer) as a JSON string, quotes included. Returns the string it encodes, or
 * `undefined` when the output is anything else (#446).
 */
function unquoteJsonString(actual: string): string | undefined {
  if (actual.length < 2 || !actual.startsWith('"') || !actual.endsWith('"')) {
    return undefined;
  }
  const parsed = tryParseJson(actual);
  return typeof parsed === "string" ? parsed : undefined;
}

/** Exact match against the raw output, or against the string a JSON-quoted output encodes. */
function equalsOutput(actual: string, expected: string): boolean {
  return actual === expected || unquoteJsonString(actual) === expected;
}

function evaluateMatcher(actual: string, spec: Exclude<ExpectSpec, string>): VerifyExpectOutcome {
  const matcher = spec.matcher;

  switch (matcher) {
    case "equals": {
      const expected = String(spec.value ?? "").trim();
      if (!equalsOutput(actual, expected)) {
        return {
          ok: false,
          actual,
          expectedDescription: describeExpectSpec(spec),
        };
      }
      return { ok: true, actual };
    }
    case "reachable": {
      if (actual.length === 0) {
        return {
          ok: false,
          actual,
          expectedDescription: "non-empty reachable output",
        };
      }
      return { ok: true, actual };
    }
    case "isNull": {
      const normalized = actual.toLowerCase();
      if (normalized !== "null" && normalized !== "") {
        return {
          ok: false,
          actual,
          expectedDescription: "null",
        };
      }
      return { ok: true, actual };
    }
    case "isArray": {
      const parsed = tryParseJson(actual);
      if (!Array.isArray(parsed)) {
        return {
          ok: false,
          actual,
          expectedDescription: "JSON array",
        };
      }
      return { ok: true, actual };
    }
    case "minLength": {
      const min = Number(spec.value);
      if (!Number.isFinite(min)) {
        throw new CaatingaError(
          `Expect matcher "minLength" requires a numeric value.`,
          CaatingaErrorCode.INVALID_CONFIG,
          'Use expect: { matcher: "minLength", value: 1 }.'
        );
      }
      const parsed = tryParseJson(actual);
      const length = Array.isArray(parsed) ? parsed.length : actual.length;
      if (length < min) {
        return {
          ok: false,
          actual,
          expectedDescription: `length >= ${min}`,
        };
      }
      return { ok: true, actual };
    }
    case "maxLength": {
      const max = Number(spec.value);
      if (!Number.isFinite(max)) {
        throw new CaatingaError(
          `Expect matcher "maxLength" requires a numeric value.`,
          CaatingaErrorCode.INVALID_CONFIG,
          'Use expect: { matcher: "maxLength", value: 100 }.'
        );
      }
      const parsed = tryParseJson(actual);
      const length = Array.isArray(parsed) ? parsed.length : actual.length;
      if (length > max) {
        return {
          ok: false,
          actual,
          expectedDescription: `length <= ${max}`,
        };
      }
      return { ok: true, actual };
    }
    case "contains": {
      const needle = String(spec.value ?? "");
      if (!actual.includes(needle)) {
        return {
          ok: false,
          actual,
          expectedDescription: `contains ${JSON.stringify(needle)}`,
        };
      }
      return { ok: true, actual };
    }
    case "matches": {
      const pattern = String(spec.value ?? "");
      let regex: RegExp;
      try {
        regex = new RegExp(pattern);
      } catch {
        throw new CaatingaError(
          `Expect matcher "matches" has invalid regex: ${pattern}`,
          CaatingaErrorCode.INVALID_CONFIG,
          'Use expect: { matcher: "matches", value: "^G[A-Z2-7]{55}$" }.'
        );
      }
      const unquoted = unquoteJsonString(actual);
      if (!regex.test(actual) && !(unquoted !== undefined && regex.test(unquoted))) {
        return {
          ok: false,
          actual,
          expectedDescription: `matches /${pattern}/`,
        };
      }
      return { ok: true, actual };
    }
    case "jsonEquals": {
      const expectedRaw = String(spec.value ?? "");
      const actualParsed = tryParseJson(actual);
      const expectedParsed = tryParseJson(expectedRaw);
      if (actualParsed === undefined || expectedParsed === undefined) {
        return {
          ok: false,
          actual,
          expectedDescription: `jsonEquals ${expectedRaw}`,
        };
      }
      if (JSON.stringify(actualParsed) !== JSON.stringify(expectedParsed)) {
        return {
          ok: false,
          actual,
          expectedDescription: `jsonEquals ${expectedRaw}`,
        };
      }
      return { ok: true, actual };
    }
    default: {
      const unknownMatcher = matcher as string;
      throw new CaatingaError(
        `Unknown expect matcher "${unknownMatcher}".`,
        CaatingaErrorCode.INVALID_CONFIG,
        `Supported matchers: ${EXPECT_MATCHERS.join(", ")}.`
      );
    }
  }
}

export function verifyExpect(actualRaw: string, spec: ExpectSpec): VerifyExpectOutcome {
  const actual = actualRaw.trim();

  if (typeof spec === "string") {
    const expected = spec.trim();
    if (!equalsOutput(actual, expected)) {
      return {
        ok: false,
        actual,
        expectedDescription: describeExpectSpec(spec),
      };
    }
    return { ok: true, actual };
  }

  return evaluateMatcher(actual, spec);
}

export function assertExpect(actualRaw: string, spec: ExpectSpec, context: string): void {
  const outcome = verifyExpect(actualRaw, spec);
  if (outcome.ok) {
    return;
  }

  throw new CaatingaError(
    `Verification failed for ${context}.`,
    CaatingaErrorCode.POST_DEPLOY_VERIFY_FAILED,
    `Expected ${outcome.expectedDescription} but got "${outcome.actual}".`
  );
}

export function parseExpectSpec(raw: string): ExpectSpec {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) {
    return trimmed;
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (typeof parsed === "object" && parsed !== null && "matcher" in parsed) {
      return parsed as Exclude<ExpectSpec, string>;
    }
  } catch {
    // fall through to string expect
  }

  return trimmed;
}

export function formatExpectDescription(spec: ExpectSpec): string {
  return describeExpectSpec(spec);
}
