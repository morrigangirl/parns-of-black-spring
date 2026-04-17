import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(__dirname, "..");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeFile(targetPath, contents) {
  ensureDir(path.dirname(targetPath));
  fs.writeFileSync(targetPath, `${contents.trim()}\n`, "utf8");
}

function initials(name) {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 3);
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function createTokenSvg({
  name,
  sublabel = "",
  fill = "#235d5a",
  fill2 = "#102a33",
  stroke = "#f3dc9a",
  accent = "#f2b95d",
  shape = "circle",
  motif = "dot"
}) {
  const badge = shape === "hex"
    ? `<polygon points="128,18 214,67 214,165 128,214 42,165 42,67" />`
    : shape === "shield"
      ? `<path d="M128 24 L210 52 L196 152 Q188 202 128 228 Q68 202 60 152 L46 52 Z" />`
      : `<circle cx="128" cy="128" r="102" />`;

  const motifMarkup = {
    dot: `<circle cx="128" cy="88" r="28" fill="${accent}" opacity="0.95" />`,
    gear: `
      <g transform="translate(128 86)">
        <circle r="28" fill="${accent}" />
        <circle r="12" fill="${fill2}" />
        <g fill="${accent}">
          <rect x="-4" y="-42" width="8" height="16" rx="2" />
          <rect x="-4" y="26" width="8" height="16" rx="2" />
          <rect x="26" y="-4" width="16" height="8" rx="2" />
          <rect x="-42" y="-4" width="16" height="8" rx="2" />
          <rect x="20" y="-31" width="8" height="16" rx="2" transform="rotate(45)" />
          <rect x="-28" y="-31" width="8" height="16" rx="2" transform="rotate(-45)" />
        </g>
      </g>
    `,
    fang: `<path d="M108 50 Q128 102 148 50 L156 102 Q128 136 100 102 Z" fill="${accent}" opacity="0.95" />`,
    eye: `
      <path d="M64 88 Q128 42 192 88 Q128 134 64 88 Z" fill="${accent}" opacity="0.95" />
      <circle cx="128" cy="88" r="16" fill="${fill2}" />
      <circle cx="128" cy="88" r="7" fill="#f7f3dc" />
    `,
    bolt: `<path d="M130 42 L90 108 H120 L106 168 L166 92 H134 L146 42 Z" fill="${accent}" opacity="0.95" />`,
    leaf: `<path d="M128 38 C176 54 194 108 168 144 C150 170 122 176 108 172 C78 162 60 128 72 92 C84 58 110 44 128 38 Z" fill="${accent}" opacity="0.95" />`
  }[motif];

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${fill}" />
          <stop offset="100%" stop-color="${fill2}" />
        </linearGradient>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#09131a" flood-opacity="0.45" />
        </filter>
      </defs>
      <rect width="256" height="256" rx="36" fill="#10161b" />
      <g fill="url(#bg)" stroke="${stroke}" stroke-width="8" filter="url(#shadow)">
        ${badge}
      </g>
      <g>${motifMarkup}</g>
      <text x="128" y="160" text-anchor="middle" fill="#f8f3df" font-family="Avenir, Trebuchet MS, sans-serif" font-size="54" font-weight="800" letter-spacing="4">${escapeHtml(initials(name))}</text>
      <rect x="28" y="186" width="200" height="34" rx="17" fill="#0e151a" opacity="0.9" />
      <text x="128" y="208" text-anchor="middle" fill="#f1d790" font-family="Avenir, Trebuchet MS, sans-serif" font-size="14" font-weight="700" letter-spacing="1.5">${escapeHtml(sublabel.toUpperCase() || name.toUpperCase())}</text>
    </svg>
  `;
}

function createCoverSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1400" height="900" viewBox="0 0 1400 900">
      <defs>
        <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#1a242f" />
          <stop offset="48%" stop-color="#32404d" />
          <stop offset="100%" stop-color="#674634" />
        </linearGradient>
        <linearGradient id="ground" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#925e3c" />
          <stop offset="100%" stop-color="#372218" />
        </linearGradient>
        <radialGradient id="crystal" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#c1fff6" />
          <stop offset="30%" stop-color="#6cf7e5" />
          <stop offset="100%" stop-color="#1a776f" />
        </radialGradient>
      </defs>
      <rect width="1400" height="900" fill="url(#sky)" />
      <rect y="560" width="1400" height="340" fill="url(#ground)" />
      <path d="M0 610 C180 580 250 620 390 590 S690 640 840 612 S1140 552 1400 610 L1400 900 L0 900 Z" fill="#261712" opacity="0.85" />
      <path d="M1080 230 L1134 416 L1016 390 Z" fill="url(#crystal)" stroke="#cbfff9" stroke-width="8" opacity="0.95" />
      <path d="M1120 170 L1188 428 L1038 392 Z" fill="none" stroke="#68f0dd" stroke-width="14" opacity="0.22" />
      <g transform="translate(160 500)" fill="#0f1518" stroke="#d8a75e" stroke-width="10">
        <ellipse cx="0" cy="0" rx="170" ry="90" />
        <ellipse cx="0" cy="-12" rx="112" ry="58" fill="#141b1f" />
        <path d="M-160 -10 L-232 -92 L-178 -126 L-104 -36 Z" />
        <path d="M158 -12 L232 -92 L178 -126 L102 -38 Z" />
        <path d="M-90 18 L-184 118 L-134 152 L-42 54 Z" />
        <path d="M90 18 L184 118 L134 152 L42 54 Z" />
        <path d="M-12 -82 L-50 -178 L-8 -196 L20 -92 Z" />
        <path d="M72 -72 L120 -164 L164 -144 L102 -60 Z" />
        <circle cx="-52" cy="-18" r="12" fill="#f6d274" />
      </g>
      <g opacity="0.84">
        <rect x="214" y="578" width="166" height="112" rx="8" fill="#4f3a2c" stroke="#be9053" stroke-width="8" />
        <rect x="394" y="556" width="130" height="134" rx="8" fill="#583e31" stroke="#be9053" stroke-width="8" />
        <rect x="538" y="596" width="184" height="94" rx="8" fill="#51372a" stroke="#be9053" stroke-width="8" />
        <path d="M196 578 H742 V542" fill="none" stroke="#d0a25e" stroke-width="10" stroke-linecap="round" />
      </g>
      <text x="132" y="148" fill="#f3deb3" font-family="Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif" font-size="118" letter-spacing="6">THE PARNS OF</text>
      <text x="132" y="264" fill="#fff0cb" font-family="Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif" font-size="154" letter-spacing="8">BLACK SPRING</text>
      <text x="134" y="336" fill="#9fd9d2" font-family="Avenir, Trebuchet MS, sans-serif" font-size="30" letter-spacing="4">A GAMMA WORLD 1E ADVENTURE FOR FOUNDRY VTT 13</text>
      <text x="134" y="770" fill="#f0d39e" font-family="Avenir, Trebuchet MS, sans-serif" font-size="36" font-weight="700">A cracked crystal is singing to the beetles. Naturally, this has become everyone else's problem.</text>
    </svg>
  `;
}

function createVillageMapSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="3000" height="2200" viewBox="0 0 3000 2200">
      <defs>
        <linearGradient id="ground" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#cfbb86" />
          <stop offset="100%" stop-color="#a67f57" />
        </linearGradient>
        <pattern id="dust" width="160" height="160" patternUnits="userSpaceOnUse">
          <circle cx="24" cy="28" r="6" fill="#a37852" opacity="0.12" />
          <circle cx="112" cy="42" r="4" fill="#8d6748" opacity="0.1" />
          <circle cx="78" cy="128" r="5" fill="#6e533d" opacity="0.08" />
        </pattern>
      </defs>
      <rect width="3000" height="2200" fill="url(#ground)" />
      <rect width="3000" height="2200" fill="url(#dust)" />
      <path d="M0 340 C320 286 520 390 790 356 S1340 244 1656 300 S2280 462 3000 350" fill="none" stroke="#7b8d98" stroke-width="84" opacity="0.34" />
      <path d="M0 346 C320 292 520 396 790 362 S1340 250 1656 306 S2280 468 3000 356" fill="none" stroke="#2e4957" stroke-width="22" opacity="0.44" />
      <path d="M248 672 C436 534 760 456 1110 424 C1484 388 1968 420 2292 562 C2556 678 2716 888 2712 1086 C2706 1342 2544 1528 2222 1680 C1900 1836 1314 1906 864 1842 C510 1792 282 1660 202 1460 C126 1270 124 1062 248 672 Z" fill="#a67a4d" stroke="#412718" stroke-width="36" />
      <path d="M372 796 C534 646 830 586 1168 556 C1512 524 1888 548 2142 650 C2400 752 2528 924 2502 1122 C2476 1320 2338 1466 2064 1602 C1778 1742 1342 1790 978 1744 C648 1702 426 1570 356 1362 C302 1204 290 980 372 796 Z" fill="#c7a16d" stroke="#744b30" stroke-width="18" />
      <path d="M388 1620 L872 1954" stroke="#6f4a2c" stroke-width="18" stroke-dasharray="24 20" opacity="0.55" />
      <path d="M2304 602 L2764 314" stroke="#6f4a2c" stroke-width="18" stroke-dasharray="24 20" opacity="0.55" />
      <path d="M980 1730 C1130 1562 1322 1414 1548 1288 C1700 1206 1858 1128 2050 1088" fill="none" stroke="#8d6340" stroke-width="34" stroke-linecap="round" opacity="0.78" />
      <path d="M1044 1678 C1164 1548 1310 1444 1474 1348 C1628 1256 1794 1174 1970 1134" fill="none" stroke="#d5bc8d" stroke-width="12" stroke-linecap="round" opacity="0.95" />
      <g fill="#70503a" stroke="#e2c994" stroke-width="14">
        <rect x="1188" y="1058" width="250" height="178" rx="14" />
        <rect x="1516" y="928" width="210" height="160" rx="12" />
        <rect x="1500" y="1184" width="276" height="176" rx="12" />
        <rect x="936" y="1188" width="198" height="152" rx="12" />
        <rect x="1888" y="1162" width="238" height="146" rx="12" />
        <rect x="1128" y="818" width="190" height="136" rx="12" />
        <rect x="1704" y="714" width="150" height="120" rx="12" />
        <rect x="796" y="952" width="108" height="108" rx="10" />
        <rect x="2140" y="1008" width="132" height="124" rx="10" />
        <rect x="2058" y="1380" width="156" height="118" rx="10" />
      </g>
      <g fill="#5e4331" stroke="#efc87d" stroke-width="10">
        <circle cx="1440" cy="1022" r="74" />
        <circle cx="1440" cy="1022" r="28" fill="#13242d" />
        <circle cx="1440" cy="1022" r="12" fill="#8af0df" />
      </g>
      <g fill="none" stroke="#503423" stroke-width="12" opacity="0.65">
        <path d="M760 1446 L988 1446 L988 1610" />
        <path d="M2056 1452 L2308 1452 L2308 1280" />
        <path d="M720 948 L608 890 L548 944 L596 1042 L698 1070" />
      </g>
      <g fill="#b07a4f" stroke="#6f482b" stroke-width="10" opacity="0.92">
        <rect x="520" y="1422" width="184" height="162" rx="10" />
        <rect x="2380" y="704" width="184" height="124" rx="10" />
        <rect x="592" y="790" width="118" height="92" rx="10" />
      </g>
      <g font-family="Avenir, Trebuchet MS, sans-serif" text-anchor="middle">
        <text x="1500" y="180" fill="#241711" font-size="86" font-weight="900" letter-spacing="6">BLACK SPRING VILLAGE</text>
        <text x="1500" y="248" fill="#4d3425" font-size="28" letter-spacing="4">dust-blown salvage hamlet around a black-water condenser</text>
        <text x="1440" y="1036" fill="#f0dca6" font-size="30" font-weight="900">BLACK SPRING</text>
        <text x="1280" y="1164" fill="#f7e6bc" font-size="24" font-weight="800">MEETING HALL</text>
        <text x="1622" y="1018" fill="#f7e6bc" font-size="24" font-weight="800">CONDENSER YARD</text>
        <text x="1638" y="1286" fill="#f7e6bc" font-size="24" font-weight="800">GRANARY</text>
        <text x="1035" y="1280" fill="#f7e6bc" font-size="24" font-weight="800">HEALER</text>
        <text x="2008" y="1254" fill="#f7e6bc" font-size="24" font-weight="800">TINKER YARD</text>
        <text x="1222" y="894" fill="#f7e6bc" font-size="24" font-weight="800">SMITHY</text>
        <text x="1778" y="780" fill="#f7e6bc" font-size="22" font-weight="800">WATCHTOWER</text>
        <text x="612" y="842" fill="#f7e6bc" font-size="20" font-weight="800">WEST GATE</text>
        <text x="2470" y="772" fill="#241711" font-size="28" font-weight="800">GOAT PENS</text>
        <text x="612" y="1502" fill="#241711" font-size="28" font-weight="800">ASH PATCH</text>
        <text x="2520" y="352" fill="#244150" font-size="32" font-weight="800">OLD CAUSEWAY</text>
      </g>
    </svg>
  `;
}

function createWildernessMapSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="3200" height="2200" viewBox="0 0 3200 2200">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#c9bf96" />
          <stop offset="100%" stop-color="#876848" />
        </linearGradient>
        <radialGradient id="crater" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#2b3944" />
          <stop offset="100%" stop-color="#171d24" />
        </radialGradient>
      </defs>
      <rect width="3200" height="2200" fill="url(#bg)" />
      <path d="M0 1520 C380 1380 618 1352 942 1410 S1602 1620 1942 1504 S2648 1222 3200 1288" fill="none" stroke="#425662" stroke-width="62" opacity="0.5" />
      <path d="M0 1522 C380 1382 618 1354 942 1412 S1602 1622 1942 1506 S2648 1224 3200 1290" fill="none" stroke="#203543" stroke-width="18" opacity="0.72" />
      <path d="M234 1640 C532 1254 878 1048 1288 940 C1666 840 2002 842 2384 978 C2664 1078 2908 1262 3002 1510 C3108 1784 2910 1926 2522 1926 C2102 1926 1710 1726 1262 1716 C876 1708 512 1836 240 1762 C118 1728 132 1730 234 1640 Z" fill="#9f7b56" opacity="0.6" />
      <path d="M1768 640 C1922 470 2114 370 2336 332 C2542 298 2724 340 2828 434 C2922 520 2956 648 2920 764 C2878 896 2784 978 2668 1040 C2528 1116 2360 1168 2142 1184 C1902 1200 1708 1146 1600 1038 C1496 934 1494 800 1768 640 Z" fill="#6d5840" opacity="0.32" />
      <path d="M110 1742 L514 1472 L908 1384 L1130 1212 L1446 1130 L1764 1126 L2068 1020 L2428 918 L2720 958" fill="none" stroke="#6f492f" stroke-width="20" stroke-dasharray="24 18" opacity="0.72" />
      <path d="M2280 1106 C2356 1008 2478 932 2612 910 C2732 890 2842 920 2910 982 C2978 1042 2984 1136 2940 1204 C2892 1278 2806 1326 2700 1350 C2568 1380 2446 1374 2352 1330 C2258 1286 2226 1178 2280 1106 Z" fill="url(#crater)" stroke="#c7e4ee" stroke-width="12" opacity="0.95" />
      <path d="M1324 820 C1492 744 1664 706 1810 714 C1966 724 2098 788 2158 886 C2216 982 2182 1086 2070 1166 C1946 1252 1780 1304 1610 1300 C1436 1296 1302 1232 1236 1128 C1168 1022 1186 882 1324 820 Z" fill="#a1bb73" opacity="0.4" stroke="#4f6530" stroke-width="16" />
      <circle cx="544" cy="1458" r="114" fill="#3d2e24" opacity="0.6" />
      <circle cx="544" cy="1458" r="76" fill="#6e90a0" opacity="0.78" />
      <circle cx="544" cy="1458" r="22" fill="#95fff2" opacity="0.95" />
      <g fill="#644735" stroke="#e4c682" stroke-width="12">
        <rect x="418" y="1558" width="152" height="114" rx="10" />
        <rect x="600" y="1544" width="120" height="96" rx="10" />
        <rect x="476" y="1710" width="198" height="72" rx="10" />
      </g>
      <g stroke="#d4b67f" stroke-width="12" fill="none" opacity="0.72">
        <path d="M824 1544 L1048 1490 L1224 1422" />
        <path d="M1280 1388 L1492 1312 L1714 1248" />
        <path d="M1840 1184 L2034 1118 L2198 1044" />
        <path d="M2320 990 L2474 972 L2624 988" />
      </g>
      <g font-family="Avenir, Trebuchet MS, sans-serif" text-anchor="middle">
        <text x="1600" y="168" fill="#251812" font-size="82" font-weight="900" letter-spacing="6">THE BROKEN REACH</text>
        <text x="1600" y="238" fill="#4f3928" font-size="30" letter-spacing="4">wilderness routes between Black Spring, the orlen's claim, and the Glasshive sinkhole</text>
        <text x="544" y="1492" fill="#f3e1b2" font-size="32" font-weight="900">BLACK SPRING</text>
        <text x="1780" y="976" fill="#23311a" font-size="42" font-weight="900">THORNGLASS ORCHARD</text>
        <text x="1778" y="1022" fill="#23311a" font-size="24" font-weight="800">Rellix waits among the broken mirrored trunks.</text>
        <text x="2612" y="1148" fill="#eaf8ff" font-size="42" font-weight="900">GLASSHIVE SINKHOLE</text>
        <text x="2580" y="1200" fill="#d6e4ec" font-size="24" font-weight="800">relay ruins and the parn nest below</text>
        <text x="1100" y="1402" fill="#f1d49c" font-size="34" font-weight="900">SCAR ROAD</text>
        <text x="290" y="1322" fill="#f1d49c" font-size="30" font-weight="800">black-water cut</text>
        <text x="2220" y="622" fill="#543925" font-size="34" font-weight="900">SUNDER RIDGE</text>
        <text x="2426" y="1580" fill="#eef6f9" font-size="32" font-weight="900">NORTH ENTRANCE</text>
      </g>
    </svg>
  `;
}

function createNestMapSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="2800" height="2000" viewBox="0 0 2800 2000">
      <defs>
        <linearGradient id="rock" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#544131" />
          <stop offset="100%" stop-color="#231815" />
        </linearGradient>
        <radialGradient id="crystal" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#e9fff8" />
          <stop offset="35%" stop-color="#88f6df" />
          <stop offset="100%" stop-color="#106661" />
        </radialGradient>
      </defs>
      <rect width="2800" height="2000" fill="#16181b" />
      <path d="M142 330 C294 198 510 146 724 170 C944 194 1100 298 1226 382 C1368 474 1488 540 1636 542 C1810 546 1926 448 2052 358 C2208 246 2380 196 2544 226 C2672 250 2738 346 2718 472 C2696 612 2552 708 2410 798 C2252 894 2106 978 2090 1124 C2076 1240 2170 1356 2222 1484 C2278 1620 2242 1748 2148 1814 C2060 1876 1912 1884 1774 1834 C1628 1780 1518 1682 1368 1650 C1202 1616 1052 1700 874 1760 C674 1826 436 1856 294 1758 C156 1664 142 1482 176 1334 C206 1202 284 1098 338 980 C412 824 408 696 332 572 C282 492 178 430 142 330 Z" fill="url(#rock)" stroke="#705742" stroke-width="22" />
      <g fill="#2c343d" stroke="#7f97a6" stroke-width="10" opacity="0.55">
        <rect x="538" y="454" width="412" height="230" rx="18" />
        <rect x="962" y="564" width="272" height="144" rx="12" />
        <rect x="1210" y="650" width="326" height="204" rx="16" />
        <rect x="1536" y="862" width="354" height="246" rx="16" />
        <rect x="1848" y="1184" width="236" height="152" rx="16" />
      </g>
      <g fill="none" stroke="#556977" stroke-width="16" opacity="0.5">
        <path d="M948 626 L1222 734" />
        <path d="M1518 770 L1698 906" />
        <path d="M1878 1076 L1958 1188" />
      </g>
      <g fill="#7d5130" stroke="#d1a264" stroke-width="10" opacity="0.88">
        <ellipse cx="870" cy="1162" rx="172" ry="108" />
        <ellipse cx="694" cy="1322" rx="136" ry="86" />
        <ellipse cx="1078" cy="1402" rx="160" ry="94" />
        <ellipse cx="1466" cy="1188" rx="182" ry="112" />
        <ellipse cx="2056" cy="918" rx="146" ry="92" />
      </g>
      <g fill="#20252b" stroke="#8aa1ac" stroke-width="14" opacity="0.78">
        <path d="M1288 962 L1412 828 L1536 962 L1414 1102 Z" />
        <circle cx="1414" cy="966" r="44" fill="#0f171b" stroke="#e2d3a0" stroke-width="12" />
      </g>
      <g fill="none" stroke="#55bdb2" stroke-width="12" opacity="0.22">
        <path d="M1282 960 L1138 960" />
        <path d="M1542 960 L1680 960" />
        <path d="M1412 822 L1412 712" />
        <path d="M1412 1110 L1412 1234" />
      </g>
      <g fill="none" stroke="#c86144" stroke-width="12" stroke-dasharray="20 18" opacity="0.74">
        <path d="M634 412 L468 580 L410 814" />
        <path d="M2260 564 L2408 672 L2510 860" />
      </g>
      <g font-family="Avenir, Trebuchet MS, sans-serif" text-anchor="middle">
        <text x="1400" y="140" fill="#f7e8bd" font-size="80" font-weight="900" letter-spacing="6">THE GLASSHIVE NEST</text>
        <text x="1400" y="210" fill="#b1d9d5" font-size="28" letter-spacing="4">cracked relay bunker, brood pits, and the relay core chamber</text>
        <text x="746" y="582" fill="#d7e1e7" font-size="26" font-weight="800">RELAY ENTRY</text>
        <text x="870" y="1166" fill="#351d13" font-size="24" font-weight="900">BROOD PIT</text>
        <text x="694" y="1328" fill="#351d13" font-size="24" font-weight="900">FEED TRENCH</text>
        <text x="1078" y="1408" fill="#351d13" font-size="24" font-weight="900">SPINE HEAP</text>
        <text x="1466" y="1194" fill="#351d13" font-size="24" font-weight="900">ALPHA DEN</text>
        <text x="2056" y="924" fill="#351d13" font-size="24" font-weight="900">SIDE CAVERN</text>
        <text x="1412" y="956" fill="#d9d1a7" font-size="30" font-weight="900">RELAY CORE</text>
        <text x="1412" y="998" fill="#90d9d1" font-size="20" font-weight="800">The Choir Shard now sits here as a separate salvage piece.</text>
      </g>
    </svg>
  `;
}

function createChoirShardSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
      <defs>
        <radialGradient id="glow" cx="50%" cy="48%" r="42%">
          <stop offset="0%" stop-color="#f0fff9" />
          <stop offset="30%" stop-color="#8ff7e0" />
          <stop offset="100%" stop-color="#1b7b73" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="facetA" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#d9fff6" />
          <stop offset="100%" stop-color="#49cfc6" />
        </linearGradient>
        <linearGradient id="facetB" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#8bf4df" />
          <stop offset="100%" stop-color="#11877f" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="none" />
      <ellipse cx="256" cy="432" rx="104" ry="26" fill="#0f1518" opacity="0.28" />
      <circle cx="256" cy="242" r="148" fill="url(#glow)" opacity="0.95" />
      <g stroke="#dffef8" stroke-width="10" stroke-linejoin="round">
        <path d="M256 72 L354 188 L256 382 L158 188 Z" fill="url(#facetA)" />
        <path d="M256 72 L302 188 L256 382 L212 188 Z" fill="url(#facetB)" opacity="0.92" />
        <path d="M158 188 L212 188 L256 382 L188 302 Z" fill="#2caea4" opacity="0.78" />
        <path d="M354 188 L302 188 L256 382 L322 302 Z" fill="#5fe6d4" opacity="0.82" />
      </g>
      <g fill="none" stroke="#86fff1" stroke-width="8" opacity="0.48">
        <path d="M256 72 L256 382" />
        <path d="M158 188 L354 188" />
      </g>
    </svg>
  `;
}

function createTrailSketchSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1000" viewBox="0 0 1400 1000">
      <rect width="1400" height="1000" fill="#e3d0a4" />
      <rect x="42" y="42" width="1316" height="916" rx="24" fill="#ecd9b0" stroke="#6c4a30" stroke-width="10" />
      <path d="M150 770 L332 662 L492 612 L654 496 L828 454 L1016 410 L1218 358" fill="none" stroke="#60422d" stroke-width="16" stroke-linecap="round" stroke-dasharray="22 18" />
      <circle cx="222" cy="764" r="42" fill="#3d2e24" />
      <circle cx="222" cy="764" r="18" fill="#85f4df" />
      <ellipse cx="764" cy="428" rx="118" ry="72" fill="#a0b773" opacity="0.55" stroke="#4d6432" stroke-width="8" />
      <ellipse cx="1206" cy="354" rx="126" ry="88" fill="#2e3942" opacity="0.78" stroke="#d5edf3" stroke-width="8" />
      <path d="M1160 280 L1250 420 M1250 280 L1160 420" stroke="#88f6df" stroke-width="10" opacity="0.55" />
      <g stroke="#7b5638" stroke-width="8" fill="none">
        <path d="M470 560 L520 484 L602 460" />
        <path d="M682 478 L734 390 L842 374" />
        <path d="M1016 406 L1110 382 L1180 378" />
      </g>
      <g font-family="Courier New, monospace" fill="#3a2618">
        <text x="90" y="120" font-size="58" font-weight="700">CAPTAIN VOSS'S TRAIL SKETCH</text>
        <text x="92" y="176" font-size="26">"Parns hit from the sinkhole. Avoid the ridge line. If you see mirrored trees, you're close."</text>
        <text x="160" y="836" font-size="30" font-weight="700">BLACK SPRING</text>
        <text x="672" y="332" font-size="28" font-weight="700">THORNGLASS ORCHARD</text>
        <text x="1084" y="520" font-size="30" font-weight="700">GLASSHIVE SINKHOLE</text>
        <text x="878" y="738" font-size="24">MARGINALIA:</text>
        <text x="878" y="778" font-size="22">- orlen seen here at dusk</text>
        <text x="878" y="810" font-size="22">- metal hum gets worse eastward</text>
        <text x="878" y="842" font-size="22">- rear cut into ruins maybe still open</text>
      </g>
    </svg>
  `;
}

function createResonanceSheetSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
      <rect width="1200" height="900" fill="#efe1be" />
      <rect x="38" y="38" width="1124" height="824" rx="20" fill="#f6e8c7" stroke="#503a29" stroke-width="10" />
      <circle cx="278" cy="380" r="120" fill="#172732" stroke="#8af5df" stroke-width="12" />
      <circle cx="278" cy="380" r="46" fill="#8af5df" />
      <path d="M278 180 C364 230 416 298 430 380 C416 462 364 530 278 580" fill="none" stroke="#4e7287" stroke-width="10" stroke-dasharray="16 12" />
      <path d="M278 132 C404 200 482 286 504 380 C482 474 404 560 278 628" fill="none" stroke="#7c98a8" stroke-width="8" stroke-dasharray="12 10" />
      <path d="M278 240 C336 278 372 328 382 380 C372 432 336 482 278 520" fill="none" stroke="#b1d6dd" stroke-width="8" />
      <rect x="646" y="220" width="380" height="232" rx="18" fill="#e6d5ae" stroke="#7b5739" stroke-width="8" />
      <path d="M716 308 L842 254 L962 308 L852 412 Z" fill="#89f0dd" opacity="0.7" stroke="#1d645c" stroke-width="8" />
      <g font-family="Courier New, monospace" fill="#2f2014">
        <text x="86" y="116" font-size="54" font-weight="700">PELL'S RESONANCE SKETCHES</text>
        <text x="88" y="168" font-size="24">condensor output notes, revised after third beetle raid</text>
        <text x="616" y="528" font-size="24">OBSERVATIONS:</text>
        <text x="616" y="568" font-size="22">- humming strongest when wind turns northeast</text>
        <text x="616" y="602" font-size="22">- barbed spines on dead parns vibrate in rhythm</text>
        <text x="616" y="636" font-size="22">- if this is a relay, something in the sinkhole woke up angry</text>
        <text x="616" y="690" font-size="22">- Mother Brin says the wounded hear it in their teeth</text>
        <text x="128" y="734" font-size="28" font-weight="700">working theory:</text>
        <text x="128" y="776" font-size="24">A cracked Ancient crystal is broadcasting some kind of swarm-compulsion.</text>
        <text x="128" y="812" font-size="24">If we don't smash it, shield it, or bury it, the raids keep coming.</text>
      </g>
    </svg>
  `;
}

function createRellixTermsSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1100" height="850" viewBox="0 0 1100 850">
      <rect width="1100" height="850" fill="#1d1f24" />
      <rect x="78" y="70" width="944" height="710" rx="28" fill="#f0ddb9" stroke="#7d5033" stroke-width="12" />
      <path d="M876 162 C948 210 980 294 952 366 C924 438 838 482 748 468 C658 454 590 386 596 304 C602 222 692 152 792 150 C818 150 850 154 876 162 Z" fill="#7f312b" opacity="0.28" />
      <g font-family="Georgia, Times New Roman, serif" fill="#2f2014">
        <text x="140" y="150" font-size="60" font-weight="700">Rellix's Terms</text>
        <text x="140" y="218" font-size="28">scratched in trade-speech and corrected by someone more telepathic than patient</text>
        <text x="140" y="314" font-size="36">Bring me the polished prism the beetles stole.</text>
        <text x="140" y="374" font-size="32">Do that, and I leave Black Spring alone.</text>
        <text x="140" y="434" font-size="32">Lie to me, and I will remember both your scent and your excuses.</text>
        <text x="140" y="530" font-size="28">rear entrance to the sinkhole marked if bargain accepted</text>
        <text x="140" y="594" font-size="28">one head says this is generosity</text>
        <text x="140" y="636" font-size="28">the other head says do not test her mood</text>
      </g>
      <path d="M786 566 C830 492 898 446 964 440" fill="none" stroke="#5b2d24" stroke-width="10" />
      <path d="M790 620 C860 588 934 590 990 620" fill="none" stroke="#5b2d24" stroke-width="10" />
    </svg>
  `;
}

function createPrismSketchSvg() {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
      <rect width="1200" height="900" fill="#ebdec0" />
      <rect x="58" y="58" width="1084" height="784" rx="22" fill="#f5e9ce" stroke="#6f5137" stroke-width="10" />
      <g transform="translate(600 388)">
        <ellipse cx="0" cy="244" rx="220" ry="40" fill="#c9b792" opacity="0.65" />
        <path d="M0 -182 L158 -18 L0 212 L-158 -18 Z" fill="#90f1e0" opacity="0.72" stroke="#1c6e67" stroke-width="10" />
        <path d="M0 -182 L0 212 M-158 -18 L158 -18" stroke="#c8fff7" stroke-width="8" opacity="0.8" />
      </g>
      <g stroke="#89f5df" stroke-width="10" opacity="0.36">
        <path d="M756 254 L970 184" />
        <path d="M760 318 L1028 318" />
        <path d="M756 382 L972 454" />
      </g>
      <g font-family="Courier New, monospace" fill="#2d1f14">
        <text x="106" y="132" font-size="54" font-weight="700">SUNKEY PRISM</text>
        <text x="108" y="186" font-size="24">scavenger sketch based on Pell's description and too much confidence</text>
        <text x="104" y="664" font-size="28">- polished Ancient cylinder, faceted like cut glass</text>
        <text x="104" y="708" font-size="28">- throws clean light farther than it should</text>
        <text x="104" y="752" font-size="28">- Rellix insists it belongs to her, which is not proof but is very on brand</text>
        <text x="104" y="796" font-size="28">- parns seem drawn to the reflections</text>
      </g>
    </svg>
  `;
}

const TOKEN_DEFINITIONS = [
  { path: "assets/tokens/pregens/nara-quill.svg", name: "Nara Quill", sublabel: "PSH SCOUT", fill: "#21536a", fill2: "#112431", motif: "eye", shape: "shield" },
  { path: "assets/tokens/pregens/brakka-siltclaw.svg", name: "Brakka Siltclaw", sublabel: "BADGEROID", fill: "#5f3a28", fill2: "#271910", motif: "fang", shape: "hex" },
  { path: "assets/tokens/pregens/ilex-nine-lives.svg", name: "Ilex Nine-Lives", sublabel: "FELINOID", fill: "#704f2c", fill2: "#2a1d10", motif: "eye", shape: "circle" },
  { path: "assets/tokens/pregens/fenrick-reedpaw.svg", name: "Fenrick Reedpaw", sublabel: "MUTATED OTTER", fill: "#2d6d58", fill2: "#123227", motif: "leaf", shape: "shield" },
  { path: "assets/tokens/pregens/hollow-crane.svg", name: "Hollow Crane", sublabel: "MUTATED HERON", fill: "#566f7d", fill2: "#1f2b33", motif: "bolt", shape: "circle" },
  { path: "assets/tokens/pregens/unit-candle-9.svg", name: "Unit Candle-9", sublabel: "ROBOTIC MEDIC", fill: "#5d6778", fill2: "#1b2230", motif: "gear", shape: "hex" },
  { path: "assets/tokens/villagers/sela-harrow.svg", name: "Speaker Sela Harrow", sublabel: "VILLAGE SPEAKER", fill: "#6e4d31", fill2: "#26180f", motif: "eye", shape: "shield" },
  { path: "assets/tokens/villagers/tern-voss.svg", name: "Captain Tern Voss", sublabel: "PALISADE CAPTAIN", fill: "#495d67", fill2: "#17242e", motif: "bolt", shape: "shield" },
  { path: "assets/tokens/villagers/mother-brin.svg", name: "Mother Brin", sublabel: "HEALER", fill: "#2f5f69", fill2: "#10262c", motif: "leaf", shape: "circle" },
  { path: "assets/tokens/villagers/cobb-irontine.svg", name: "Cobb Irontine", sublabel: "SMITH", fill: "#814936", fill2: "#311710", motif: "fang", shape: "hex" },
  { path: "assets/tokens/villagers/pell-mender.svg", name: "Pell Mender", sublabel: "TINKER", fill: "#49705a", fill2: "#163125", motif: "gear", shape: "circle" },
  { path: "assets/tokens/villagers/lantern-8.svg", name: "Lantern-8", sublabel: "WELL TENDER", fill: "#6b7082", fill2: "#212633", motif: "gear", shape: "hex" }
];

export function generateAllAssets(repoRoot = defaultRepoRoot) {
  writeFile(path.join(repoRoot, "assets/module-cover.svg"), createCoverSvg());
  writeFile(path.join(repoRoot, "assets/maps/black-spring-village.svg"), createVillageMapSvg());
  writeFile(path.join(repoRoot, "assets/maps/broken-reach-wilderness.svg"), createWildernessMapSvg());
  writeFile(path.join(repoRoot, "assets/maps/glasshive-nest.svg"), createNestMapSvg());
  writeFile(path.join(repoRoot, "assets/props/choir-shard.svg"), createChoirShardSvg());
  writeFile(path.join(repoRoot, "assets/handouts/voss-trail-sketch.svg"), createTrailSketchSvg());
  writeFile(path.join(repoRoot, "assets/handouts/pell-resonance-sketches.svg"), createResonanceSheetSvg());
  writeFile(path.join(repoRoot, "assets/handouts/rellix-terms.svg"), createRellixTermsSvg());
  writeFile(path.join(repoRoot, "assets/handouts/sunkey-prism.svg"), createPrismSketchSvg());

  for (const definition of TOKEN_DEFINITIONS) {
    writeFile(path.join(repoRoot, definition.path), createTokenSvg(definition));
  }

  return {
    generated: [
      "assets/module-cover.svg",
      "assets/maps/black-spring-village.svg",
      "assets/maps/broken-reach-wilderness.svg",
      "assets/maps/glasshive-nest.svg",
      "assets/props/choir-shard.svg",
      "assets/handouts/voss-trail-sketch.svg",
      "assets/handouts/pell-resonance-sketches.svg",
      "assets/handouts/rellix-terms.svg",
      "assets/handouts/sunkey-prism.svg",
      ...TOKEN_DEFINITIONS.map((definition) => definition.path)
    ]
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = generateAllAssets(defaultRepoRoot);
  console.log(`Generated ${result.generated.length} asset files.`);
}
