import { describe, expect, it } from "vitest";
import {
  calculateCidr,
  convertCurl,
  formatCss,
  formatSql,
  formatXmlHtml,
  generateTotp,
} from "./netAndCurl";

describe("advanced developer, network, and crypto utilities", () => {
  it("formats SQL, XML/HTML, CSS, and converts cURL commands", () => {
    expect(formatSql("select id, name from users where active = 1")).toContain("\nFROM");
    expect(formatXmlHtml("<a><b>hi</b></a>")).toContain("  <b>");
    expect(formatCss("body{color:red;margin:0}")).toContain("  color:red;");

    const fetchCode = convertCurl(
      `curl -X POST https://api.example.com/v1 -H "Authorization: Bearer tok" -d '{"a":1}'`,
      "fetch"
    );
    expect(fetchCode).toContain("fetch(");
    expect(fetchCode).toContain("Authorization");
  });

  it("calculates IPv4 CIDR subnets and RFC 6238 TOTP codes", async () => {
    const cidr = calculateCidr("192.168.1.42/24");
    expect(cidr).not.toBeNull();
    expect(cidr?.network).toBe("192.168.1.0");
    expect(cidr?.broadcast).toBe("192.168.1.255");
    expect(cidr?.usableHosts).toBe(254);

    const { code, remainingSec } = await generateTotp("JBSWY3DPEHPK3PXP", 59_000, 30);
    expect(code).toMatch(/^\d{6}$/);
    expect(remainingSec).toBeGreaterThan(0);
  });
});

