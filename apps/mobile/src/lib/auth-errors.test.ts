import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./auth-errors";

describe("authErrorMessage", () => {
  it("maps known Supabase error codes to plain language", () => {
    expect(authErrorMessage("invalid_credentials", "x")).toBe(
      "The email or password is incorrect.",
    );
    expect(authErrorMessage("otp_expired", "x")).toBe("That code is incorrect or has expired.");
  });

  it("uses the fallback for unknown or missing codes", () => {
    expect(authErrorMessage("something_new", "Try again.")).toBe("Try again.");
    expect(authErrorMessage(undefined, "Try again.")).toBe("Try again.");
  });
});
