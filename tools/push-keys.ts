// Makes the pair of keys that phone alerts need. The secret half goes into a file that git ignores, never onto the screen.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const FILE = "private/push-key.json";
if (existsSync(FILE)) { console.error(`${FILE} already exists. New keys would cut off every phone that is connected. Move that file away first if you are sure.`); process.exit(1); }
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
mkdirSync("private", { recursive: true });
writeFileSync(FILE, JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)));
console.log(`Secret half saved in ${FILE}. Public half, for .env.production.local:\nVITE_PUSH_KEY=${Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url")}`);
