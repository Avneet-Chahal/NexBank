
import { describe, test, expect } from "@jest/globals";

import {
  findUserByEmail,
  verifyPassword,
  sanitizeUser
} from "../../src/data/userStore.js";

describe("Authentication Module - Jest Tests", () => {

  // Test 1: Find an existing user
  test("should find an existing user by email", () => {
    const user = findUserByEmail("demo@nexbank.com");

    expect(user).not.toBeNull();
    expect(user.email).toBe("demo@nexbank.com");
  });

  // Test 2: Handle a user who does not exist
  test("should return null for an unknown email", () => {
    const user = findUserByEmail("unknown@nexbank.com");

    expect(user).toBeNull();
  });

  // Test 3: Verify correct password
  test("should accept the correct password", async () => {
    const user = findUserByEmail("demo@nexbank.com");

    const result = await verifyPassword(
      "Demo@123",
      user.passwordHash
    );

    expect(result).toBe(true);
  });

  // Test 4: Reject incorrect password
  test("should reject an incorrect password", async () => {
    const user = findUserByEmail("demo@nexbank.com");

    const result = await verifyPassword(
      "WrongPassword123",
      user.passwordHash
    );

    expect(result).toBe(false);
  });

  // Test 5: Remove sensitive fields from user response
  test("should remove password and passwordHash from user data", () => {
    const rawUser = {
      id: "NX-TEST",
      name: "Test User",
      email: "test@nexbank.com",
      password: "PlainPassword123",
      passwordHash: "hashed_password_value",
      role: "customer"
    };

    const result = sanitizeUser(rawUser);

    expect(result).not.toHaveProperty("password");
    expect(result).not.toHaveProperty("passwordHash");
    expect(result.email).toBe("test@nexbank.com");
  });

});
