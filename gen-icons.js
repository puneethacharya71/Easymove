/** Generate EasyMove PWA icons from an inline SVG using sharp. */
const sharp = require("/home/z/my-project/easymove/node_modules/sharp");
const fs = require("fs");
const path = require("path");

const OUT = "/home/z/my-project/easymove/public/icons";

const iconSvg = (pad) => `
<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FAF9F6"/>
      <stop offset="100%" stop-color="#E3F0EC"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="1024" height="1024" rx="${pad > 0 ? 0 : 220}" fill="url(#bg)"/>
  <g transform="translate(512,512)">
    <path d="M0 -340 A340 340 0 0 1 340 0" stroke="#F5A6D0" stroke-width="56" stroke-linecap="round" fill="none"/>
    <path d="M340 0 A340 340 0 0 1 0 340" stroke="#A78BFA" stroke-width="56" stroke-linecap="round" fill="none"/>
    <path d="M0 340 A340 340 0 0 1 -340 0" stroke="#7DD3FC" stroke-width="56" stroke-linecap="round" fill="none"/>
    <path d="M-340 0 A340 340 0 0 1 0 -340" stroke="#B7E4A8" stroke-width="56" stroke-linecap="round" fill="none"/>
    <circle cx="0" cy="-190" r="62" fill="#2E7D6B"/>
    <path d="M0 -110 L0 130" stroke="#2E7D6B" stroke-width="66" stroke-linecap="round"/>
    <path d="M0 -40 L-165 -140" stroke="#2E7D6B" stroke-width="66" stroke-linecap="round"/>
    <path d="M0 -40 L165 -140" stroke="#2E7D6B" stroke-width="66" stroke-linecap="round"/>
    <path d="M0 130 L-105 285" stroke="#2E7D6B" stroke-width="66" stroke-linecap="round"/>
    <path d="M0 130 L105 285" stroke="#2E7D6B" stroke-width="66" stroke-linecap="round"/>
  </g>
</svg>`;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const jobs = [
    { file: "icon-192.png", size: 192, pad: 0 },
    { file: "icon-512.png", size: 512, pad: 0 },
    { file: "icon-maskable-512.png", size: 512, pad: 1 },
  ];
  for (const job of jobs) {
    const svg = Buffer.from(iconSvg(job.pad));
    await sharp(svg)
      .resize(job.size, job.size)
      .png()
      .toFile(path.join(OUT, job.file));
    console.log("wrote", job.file);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
