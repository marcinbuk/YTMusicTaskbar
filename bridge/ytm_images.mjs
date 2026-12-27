// Downloads covers and posters. Their addresses come from other programs and web pages, so they are not trusted:
// only pictures from the public internet over HTTPS, never from this PC or the home network, and never more than MAX_BYTES.
import dns from "node:dns";
import https from "node:https";
import net from "node:net";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_SIDE = 8192; // as in the wallpaper plugin (plugins/src/YTMWall.c)
const MAX_PIXELS = 32 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 5000;

const notPublic = new net.BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
]) notPublic.addSubnet(address, bits, "ipv4"); // 198.18.0.0/15 is left out: some VPN programs answer every name with an address from there
// Of IPv6 only 2000::/3 is the public internet; these parts of it are not, or they wrap an IPv4 address
const publicV6 = new net.BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [address, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) notPublic.addSubnet(address, bits, "ipv6");

export function isPublicAddress(address) {
  const kind = net.isIP(address);
  if (kind === 4) return !notPublic.check(address, "ipv4");
  if (kind === 6) return publicV6.check(address, "ipv6") && !notPublic.check(address, "ipv6");
  return false;
}

// Looks the name up and connects to exactly the address that was checked, so it cannot change in between
function lookupPublic(host, options, done) {
  dns.lookup(host, { ...options, all: true }, (err, found) => {
    if (err) return done(err);
    const ok = found.filter((a) => isPublicAddress(a.address));
    if (!ok.length) return done(new Error("not a public address"));
    if (options.all) done(null, ok);
    else done(null, ok[0].address, ok[0].family);
  });
}

// The address as it may be fetched, or null
export function publicImageUrl(raw, base) {
  let url;
  try { url = new URL(raw, base); } catch { return null; }
  if (url.protocol === "http:" && !url.port) url.protocol = "https:"; // the picture servers have both
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const literal = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(literal) && !isPublicAddress(literal)) return null;
  return url;
}

// Width and height of a PNG or JPEG, or null
function pictureSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return null;
  for (let at = 2; at + 9 <= b.length && b[at] === 0xff; ) {
    const kind = b[at + 1];
    if (kind === 0xff) at += 1;
    else if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return [b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)];
    else at += 2 + b.readUInt16BE(at + 2);
  }
  return null;
}

// True for a PNG or JPEG that Rainmeter can draw. A file of a few KB can claim to be 60000 pixels wide, and unpacking it
// would take gigabytes of memory.
export function isPicture(bytes) {
  const [w, h] = (bytes && pictureSize(bytes)) || [0, 0];
  return w > 0 && h > 0 && w <= MAX_SIDE && h <= MAX_SIDE && w * h <= MAX_PIXELS;
}

const agent = new https.Agent({ keepAlive: true, maxSockets: 6, timeout: 15000 });

function getOnce(url, signal) {
  return new Promise((resolve, reject) => {
    const headers = { Accept: "image/jpeg,image/png,image/*;q=0.5", "Accept-Encoding": "identity" };
    const req = https.get(url, { agent, lookup: lookupPublic, signal, headers }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.destroy();
        resolve({ location: res.headers.location });
        return;
      }
      if (code !== 200 || Number(res.headers["content-length"] || 0) > MAX_BYTES) {
        res.destroy();
        resolve({ body: null });
        return;
      }
      const parts = [];
      let size = 0;
      res.on("data", (part) => {
        size += part.length;
        if (size > MAX_BYTES) {
          res.destroy();
          resolve({ body: null });
          return;
        }
        parts.push(part);
      });
      res.on("end", () => resolve({ body: Buffer.concat(parts) }));
      res.on("error", reject);
    });
    req.on("error", reject);
  });
}

// The bytes of the picture, or null
export async function downloadImage(rawUrl, get = getOnce) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = publicImageUrl(rawUrl);
  try {
    for (let i = 0; url && i <= MAX_REDIRECTS; i++) {
      const answer = await get(url, signal);
      if (answer.location === undefined) return answer.body;
      url = publicImageUrl(answer.location, url);
    }
  } catch {}
  return null;
}
