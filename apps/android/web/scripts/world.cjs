const topo = require("topojson-client"),
  atlas = require("world-atlas/land-110m.json");
const paths = topo
  .feature(atlas, atlas.objects.land)
  .features.flatMap((f) =>
    f.geometry.coordinates.map((poly) =>
      poly
        .map(
          (ring) =>
            "M" +
            ring
              .map(([x, y]) => Math.round(x + 180) + "," + Math.round(90 - y))
              .filter((p, i, a) => p !== a[i - 1])
              .join(" ") +
            "Z",
        )
        .join(""),
    ),
  )
  .join("");
require("fs").writeFileSync(
  "public/world.svg",
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180"><path fill="#346750" stroke="#88b99b" stroke-width=".25" d="' +
    paths +
    '"/></svg>',
);
