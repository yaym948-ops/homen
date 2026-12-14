import { describe, expect, it } from "vitest";
import { cleanContacts, parseVcf } from "../src/core/contacts";

const vcf = `BEGIN:VCARD
VERSION:3.0
FN:سالم العتيبي
N:العتيبي;سالم;;;
TEL;TYPE=CELL:+966 55 123 4567
TEL;TYPE=HOME:0551234567
END:VCARD
BEGIN:VCARD
VERSION:2.1
N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=D9=86=D9=88=D8=B1=D8=A9;;;;
TEL;CELL:0509998877
END:VCARD
BEGIN:VCARD
FN:No phone
END:VCARD
BEGIN:VCARD
FN:Bad
TEL:12
END:VCARD`;

describe("phone contacts", () => {
  it("reads a vcf file, one row per valid number, repeats dropped", () => {
    expect(parseVcf(vcf)).toEqual([
      { name: "سالم العتيبي", phone: "966551234567" },
      { name: "نورة", phone: "966509998877" },
    ]);
  });
  it("skips numbers already in the clients list", () => {
    expect(cleanContacts([{ name: "أ", phone: "0551234567" }, { phone: "0501112222" }], ["966551234567"])).toEqual([{ name: "عميل", phone: "966501112222" }]);
  });
});
