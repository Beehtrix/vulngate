import { describe, expect, it } from "vitest";
import { SwiftAdapter } from "../src/languages/swift.js";

describe("SwiftAdapter", () => {
  const adapter = new SwiftAdapter();

  it("extracts classes, structs, actors, enums, protocols, functions, and methods", () => {
    const code = [
      "import Foundation",
      "",
      "// func fakeCommentedOut() {}",
      "/*",
      " class FakeInBlockComment {",
      "   func ghostMethod() {}",
      " }",
      "*/",
      "",
      "@MainActor",
      "public final class AuthService: BaseService {",
      "    private let token: String",
      "    init(token: String) { self.token = token }",
      "",
      "    func verifyToken(_ raw: String) -> Bool {",
      "        if raw.isEmpty { return false }",
      "        return true",
      "    }",
      "",
      "    static func makeDefault() -> AuthService {",
      "        AuthService(token: \"demo\")",
      "    }",
      "}",
      "",
      "struct TokenPair {",
      "    func refresh<T: Equatable>(_ newValue: T) {}",
      "}",
      "",
      "actor SessionStore {",
      "    func reset() {}",
      "}",
      "",
      "enum Role: String {",
      "    case admin",
      "    func label() -> String { rawValue }",
      "}",
      "",
      "protocol TokenVerifier {",
      "    func check(_ token: String) -> Bool",
      "}",
      "",
      "extension AuthService {",
      "    func auditLog() {}",
      "}",
      "",
      "func sanitizeInput(_ value: String) -> String {",
      "    value.trimmingCharacters(in: .whitespaces)",
      "}",
      "",
    ].join("\n");

    const syms = adapter.extractSymbols(code, "src/AuthService.swift");
    const qualified = syms.map((s) => `${s.kind}:${s.qualifiedName}`);

    expect(qualified).toContain("class:AuthService");
    expect(qualified).toContain("method:AuthService.verifyToken");
    expect(qualified).toContain("method:AuthService.makeDefault");
    expect(qualified).toContain("class:TokenPair");
    expect(qualified).toContain("method:TokenPair.refresh");
    expect(qualified).toContain("class:SessionStore");
    expect(qualified).toContain("method:SessionStore.reset");
    expect(qualified).toContain("class:Role");
    expect(qualified).toContain("method:Role.label");
    expect(qualified).toContain("interface:TokenVerifier");
    expect(qualified).toContain("method:TokenVerifier.check");
    expect(qualified).toContain("method:AuthService.auditLog");
    expect(qualified).toContain("function:sanitizeInput");
    expect(qualified).not.toContain("class:extension");
    expect(syms.some((s) => s.qualifiedName === "AuthService")).toBe(true);
    expect(qualified.filter((q) => q === "class:AuthService")).toHaveLength(1);

    expect(qualified).not.toContain("function:fakeCommentedOut");
    expect(qualified).not.toContain("class:FakeInBlockComment");
    expect(qualified).not.toContain("method:FakeInBlockComment.ghostMethod");
    expect(qualified).not.toContain("method:AuthService.init");
  });

  it("skips nested block comments and string literals while tracking braces", () => {
    const code = [
      "struct Parser {",
      "    let template = \"class NotARealClass { func nope() {} }\"",
      "    let escaped = \"a \\\"quoted\\\" brace }\"",
      "    /* outer /* nested class Hidden { func hidden() {} } */ still comment } */",
      "    func parse() -> String {",
      "        let multi = \"\"\"",
      "        func notAFunction() {",
      "            class AlsoNotReal {",
      "        \"\"\"",
      "        let interpolated = \"value: \\(template.count)\"",
      "        return multi + interpolated",
      "    }",
      "}",
      "func after() {}",
      "",
    ].join("\n");

    const syms = adapter.extractSymbols(code, "Sources/Parser.swift");
    const qualified = syms.map((s) => `${s.kind}:${s.qualifiedName}`);

    expect(qualified).toEqual([
      "class:Parser",
      "method:Parser.parse",
      "function:after",
    ]);
  });

  it("handles same-line opening braces and empty input safely", () => {
    expect(adapter.extractSymbols("", "empty.swift")).toEqual([]);

    const syms = adapter.extractSymbols(
      "class Quick {\n  func run() {}\n}\nfunc after() {}\n",
      "Quick.swift",
    );
    const qualified = syms.map((s) => `${s.kind}:${s.qualifiedName}`);
    expect(qualified).toEqual(["class:Quick", "method:Quick.run", "function:after"]);
  });

  it("supports backticked function names and skips directives and plain properties", () => {
    const code = [
      "#if DEBUG",
      "var computed: Int { 1 }",
      "func `default`() -> Int { 1 }",
      "#endif",
      "",
    ].join("\n");
    const syms = adapter.extractSymbols(code, "Sources/Keywords.swift");
    expect(syms.map((s) => `${s.kind}:${s.qualifiedName}`)).toEqual(["function:default"]);
  });
});
