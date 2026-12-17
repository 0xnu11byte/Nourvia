const sharp = require("sharp");
let seed = 18;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1800" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#eef0e4"/>';
function path(d, c, w) {
  svg +=
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" stroke-linejoin="round"/>';
}
function road(d, w) {
  path(d, "#d2d8c4", w + 2);
  path(d, "#fffefa", w);
}
for (let i = 0; i < 4; i++) {
  svg +=
    '<g transform="translate(' +
    (i % 2) * 600 +
    " " +
    (i > 1 ? 450 : 0) +
    ") rotate(" +
    [-12, 17, 8, -20][i] +
    ' 300 225)">';
  for (let x = -50; x < 700; x += 65)
    for (let y = -50; y < 550; y += 46) {
      const park = rand() < 0.12;
      svg +=
        '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="61" height="42" rx="5" fill="' +
        (park ? "#b5daae" : "#e5e6da") +
        '"/>';
      if (!park)
        for (let j = 0; j < 6; j++)
          svg +=
            '<rect x="' +
            (x + 4 + (j % 3) * 19) +
            '" y="' +
            (y + 4 + Math.floor(j / 3) * 18) +
            '" width="' +
            (10 + rand() * 7) +
            '" height="' +
            (8 + rand() * 8) +
            '" rx="1" fill="#d5dbd0"/>';
    }
  for (let x = 0; x < 700; x += 130) road("M" + x + " -80v680", 4);
  for (let y = 0; y < 500; y += 92) road("M-100 " + y + "h860", 5);
  svg += "</g>";
}
const river = "M440 -40 C780 245 315 320 557 486 S779 588 562 970";
path(river, "#abd4ab", 97);
path(river, "#8bc8ce", 65);
for (const d of [
  "M-50 450 Q320 170 660 243 T1280 105",
  "M130 980 Q322 410 1000 402 L1250 320",
  "M90 0 L320 345 L271 566 L890 760 L1100 920",
  "M890 0 L820 342 L900 645 L674 930",
  "M0 704 L383 585 L729 578 L1200 490",
  "M345 0 L300 260 L250 620 L0 750",
  "M1000 30 Q1200 400 970 916",
])
  road(d, 10);
for (const [x, y, t] of [
  [330, 405, "WEST PARK"],
  [728, 320, "HILLSIDE"],
  [380, 705, "RIVERSIDE"],
  [825, 540, "EAST BANK"],
])
  svg +=
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-family="DejaVu Sans" font-weight="bold" letter-spacing="2" fill="#628275" font-size="10">' +
    t +
    "</text>";
sharp(Buffer.from(svg + "</svg>"))
  .webp({ quality: 85 })
  .toFile("public/city.webp");
