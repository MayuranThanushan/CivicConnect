import { expect, test } from "vitest";
import { districtAt, enoughWords, goodEmail, goodName, goodPassword, badPlace, badText, phoneLK, reference } from "../src/check.ts";

test("only Sri Lankan phone numbers pass, and all are kept in one form", () => {
  for (const [typed, kept] of [["077 123 4567", "0771234567"], ["+94 77-123-4567", "0771234567"], ["0094771234567", "0771234567"], ["(011) 269 1111", "0112691111"], ["0812222222", "0812222222"]]) expect(phoneLK(typed!), typed).toBe(kept);
  for (const bad of ["", "12", "+91 98765 43210", "+1 202 555 0100", "00771234567", "077123456", "07712345678", "077 abc 4567"]) expect(phoneLK(bad), bad).toBeNull();
});
test("names, places and words work in all three languages", () => {
  for (const n of ["Nimal Perera", "නිමල් පෙරේරා", "கவிதா", "S. O'Neil"]) expect(goodName(n), n).toBe(true);
  for (const n of ["", "x", "12345", "Nimal 77", "www.spam.com"]) expect(goodName(n), n).toBe(false);
  for (const p of ["Galle Road", "ගාලු පාර", "காலி வீதி", "Km 14, near temple"]) expect(badPlace(p), p).toBe(null);
  for (const p of ["", "12", "...", "http://x.lk/abc"]) expect(badPlace(p), p).not.toBe(null);
  expect(badText("See https://spam.example")).toBe("noLinks");
  expect(enoughWords("a sign")).toBe(false);
});
test("emails, passwords and references", () => {
  expect(goodEmail("a@b.lk")).toBe(true);
  for (const e of ["a@b", "a b@c.lk", "@c.lk", "a@b..lk"]) expect(goodEmail(e), e).toBe(false);
  expect(goodPassword("long enough one", "nimal@x.lk")).toBe(true);
  for (const p of ["short", "aaaaaaaaaaaa", "nimal-2026-x"]) expect(goodPassword(p, "nimal@x.lk"), p).toBe(false);
  expect(reference(" cmb 1024 ")).toBe("CMB-1024");
  for (const r of ["1024", "CMB", "TOOLONG-1", "CMB-12x"]) expect(reference(r), r).toBeNull();
});
test("a point is matched to its district, and the sea and India are refused", () => {
  const places: [string, number, number][] = [["colombo", 6.9344, 79.8428], ["kandy", 7.2906, 80.6337], ["galle", 6.0262, 80.2170], ["jaffna", 9.6615, 80.0255], ["trincomalee", 8.5874, 81.2152], ["puttalam", 8.2333, 79.7667], ["mannar", 9.0833, 79.8167], ["hambantota", 6.1241, 81.1185], ["matara", 5.9210, 80.5880], ["jaffna", 9.8167, 80.2333], ["jaffna", 9.5130, 79.6900], ["jaffna", 9.6100, 79.7740], ["nuwara_eliya", 6.9497, 80.7891]];
  expect(places.filter(([id, lat, lng]) => districtAt({ lat, lng }) !== id).map(([id, lat, lng]) => [id, districtAt({ lat, lng }), lat, lng])).toEqual([]);
  for (const [lat, lng] of [[9.2881, 79.3129], [6.9, 79.6], [5.7, 80.5], [7.5, 82], [51.5, -0.1]]) expect(districtAt({ lat: lat!, lng: lng! }), `${lat}`).toBeNull();
});
