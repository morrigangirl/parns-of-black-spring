import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { generateAllAssets } from "./generate-assets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const responseModel = process.env.OPENAI_RESPONSE_MODEL || "gpt-4.1";
const imagesEditModel = process.env.OPENAI_IMAGES_MODEL || "gpt-image-1.5";
const concurrency = Math.max(1, Number(process.env.OPENAI_IMAGE_CONCURRENCY || "2"));
const magickBinary = fs.existsSync("/opt/homebrew/bin/magick") ? "/opt/homebrew/bin/magick" : "magick";
const qlmanageBinary = "/usr/bin/qlmanage";
const manifestPath = path.join(repoRoot, "assets", "openai-generated-assets.json");
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "parns-of-black-spring-"));
let activeBackend = process.env.OPENAI_IMAGE_BACKEND || "auto";

function ensureDir(targetPath) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
}

function parseArgs(argv) {
  const options = { force: false, matches: [] };
  for (const arg of argv) {
    if (arg === "--force") {
      options.force = true;
      continue;
    }
    if (arg === "--help") {
      options.help = true;
      continue;
    }
    if (arg.startsWith("--match=")) {
      const value = arg.slice("--match=".length).trim();
      if (value) options.matches.push(value.toLowerCase());
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));

if (options.help) {
  console.log([
    "Usage: OPENAI_API_KEY=... node scripts/generate-openai-assets.mjs [--force] [--match=term]",
    "",
    "Examples:",
    "  OPENAI_API_KEY=... node scripts/generate-openai-assets.mjs",
    "  OPENAI_API_KEY=... node scripts/generate-openai-assets.mjs --match=module-cover --match=nara-quill --force"
  ].join("\n"));
  process.exit(0);
}

const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  throw new Error("OPENAI_API_KEY is required in the environment. The script will not write it anywhere, because that would be a terrible hobby.");
}

generateAllAssets(repoRoot);

function matchesFilters(spec) {
  if (!options.matches.length) return true;
  const haystack = `${spec.id} ${spec.outputPath}`.toLowerCase();
  return options.matches.some((term) => haystack.includes(term));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function runMagick(args) {
  execFileSync(magickBinary, args, { stdio: "ignore" });
}

function parseSize(size) {
  const [width, height] = size.split("x").map((value) => Number(value || "0"));
  if (!width || !height) {
    throw new Error(`Invalid size "${size}".`);
  }
  return { width, height };
}

function imageMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ext === ".jpg" || ext === ".jpeg"
    ? "image/jpeg"
    : ext === ".webp"
      ? "image/webp"
      : "image/png";
}

function toDataUrl(filePath) {
  const mime = imageMimeType(filePath);
  const base64 = fs.readFileSync(filePath).toString("base64");
  return `data:${mime};base64,${base64}`;
}

function resolveLocalPath(localPath) {
  return path.isAbsolute(localPath) ? localPath : path.join(repoRoot, localPath);
}

function renderGuidePreview(inputPath, maxEdge, id, suffix = "ql") {
  const absoluteInput = resolveLocalPath(inputPath);
  const previewDir = fs.mkdtempSync(path.join(tempRoot, `${id}-${suffix}-`));
  execFileSync(qlmanageBinary, ["-t", "-s", String(maxEdge), "-o", previewDir, absoluteInput], { stdio: "ignore" });
  return path.join(previewDir, `${path.basename(absoluteInput)}.png`);
}

function rasterizeGuide(inputPath, guideSize, id) {
  const targetPath = path.join(tempRoot, `${id}-guide.png`);
  const { width, height } = parseSize(guideSize);
  const previewPath = renderGuidePreview(inputPath, Math.max(width, height), id);
  runMagick([previewPath, "-resize", `${guideSize}!`, targetPath]);
  return targetPath;
}

function sanitizeSvgGuide(inputPath, id) {
  const absoluteInput = resolveLocalPath(inputPath);
  if (path.extname(absoluteInput).toLowerCase() !== ".svg") {
    return absoluteInput;
  }

  const sanitizedPath = path.join(tempRoot, `${id}-guide-sanitized.svg`);
  const source = fs.readFileSync(absoluteInput, "utf8");
  const sanitized = source
    .replace(/<text\b[\s\S]*?<\/text>/gi, "")
    .replace(/<g\b[^>]*font-family[^>]*>\s*<\/g>/gi, "");
  fs.writeFileSync(sanitizedPath, sanitized, "utf8");
  return sanitizedPath;
}

function fitIntoCanvas(sourceWidth, sourceHeight, canvasWidth, canvasHeight) {
  const scale = Math.min(canvasWidth / sourceWidth, canvasHeight / sourceHeight);
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const x = Math.floor((canvasWidth - width) / 2);
  const y = Math.floor((canvasHeight - height) / 2);
  return { x, y, width, height };
}

function createMapGuideAssets(spec) {
  const canvas = parseSize(spec.size);
  const cropRegion = fitIntoCanvas(spec.targetWidth, spec.targetHeight, canvas.width, canvas.height);
  const sourcePath = spec.stripGuideText ? sanitizeSvgGuide(spec.inputPath, spec.id) : resolveLocalPath(spec.inputPath);
  const previewPath = renderGuidePreview(sourcePath, Math.max(spec.targetWidth, spec.targetHeight), spec.id, "map-guide");
  const guidePath = path.join(tempRoot, `${spec.id}-guide-map.png`);
  const maskPath = path.join(tempRoot, `${spec.id}-mask.png`);
  const right = cropRegion.x + cropRegion.width - 1;
  const bottom = cropRegion.y + cropRegion.height - 1;
  const drawCommands = [];

  if (cropRegion.x > 0) {
    drawCommands.push("rectangle 0,0 " + (cropRegion.x - 1) + "," + (canvas.height - 1));
  }
  if (cropRegion.y > 0) {
    drawCommands.push(`rectangle 0,0 ${canvas.width - 1},${cropRegion.y - 1}`);
  }
  if (right < canvas.width - 1) {
    drawCommands.push(`rectangle ${right + 1},0 ${canvas.width - 1},${canvas.height - 1}`);
  }
  if (bottom < canvas.height - 1) {
    drawCommands.push(`rectangle 0,${bottom + 1} ${canvas.width - 1},${canvas.height - 1}`);
  }

  runMagick([
    previewPath,
    "-resize", `${cropRegion.width}x${cropRegion.height}!`,
    "-background", spec.padColor ?? "#000000",
    "-gravity", "center",
    "-extent", `${canvas.width}x${canvas.height}`,
    guidePath
  ]);

  runMagick([
    "-size", `${canvas.width}x${canvas.height}`,
    "xc:none",
    "-stroke", "none",
    "-fill", "white",
    ...drawCommands.flatMap((command) => ["-draw", command]),
    maskPath
  ]);

  return {
    inputImagePaths: [guidePath],
    maskPath,
    cropRegion
  };
}

function prepareGuideAssets(spec) {
  if (!spec.inputPath) {
    return { inputImagePaths: [] };
  }

  if (spec.kind === "map") {
    return createMapGuideAssets(spec);
  }

  return {
    inputImagePaths: [rasterizeGuide(spec.inputPath, spec.guideSize, spec.id)]
  };
}

async function requestImagesEdit(spec, inputImagePaths = [], guideAssets = {}) {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const form = new FormData();
    form.append("model", spec.imageModel ?? imagesEditModel);
    form.append("prompt", spec.prompt);
    form.append("size", spec.size);
    form.append("quality", spec.quality);
    if (spec.background) {
      form.append("background", spec.background);
    }
    if (spec.outputFormat) {
      form.append("output_format", spec.outputFormat);
    }

    for (const imagePath of inputImagePaths) {
      const blob = new Blob([fs.readFileSync(imagePath)], { type: imageMimeType(imagePath) });
      form.append("image", blob, path.basename(imagePath));
    }

    if (spec.useMask && guideAssets.maskPath) {
      const maskBlob = new Blob([fs.readFileSync(guideAssets.maskPath)], { type: "image/png" });
      form.append("mask", maskBlob, path.basename(guideAssets.maskPath));
    }

    const response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`
      },
      body: form
    });

    if (!response.ok) {
      const errorText = await response.text();
      if ((response.status === 429 || response.status >= 500) && attempt < 4) {
        await sleep(1500 * attempt);
        continue;
      }
      throw new Error(`OpenAI images edit failed for ${spec.id} with ${response.status}: ${errorText}`);
    }

    const payload = await response.json();
    const imageEntry = Array.isArray(payload.data) ? payload.data[0] : null;
    if (imageEntry?.b64_json) {
      return {
        base64: imageEntry.b64_json,
        revisedPrompt: imageEntry.revised_prompt ?? null,
        responseId: null,
        backend: spec.imageModel ?? imagesEditModel
      };
    }

    if (attempt < 4) {
      await sleep(1000 * attempt);
      continue;
    }

    throw new Error(`No image payload returned for ${spec.id}.`);
  }

  throw new Error(`Exhausted retries for ${spec.id}.`);
}

async function requestImage(spec, guideAssets = {}) {
  const inputImagePaths = guideAssets.inputImagePaths ?? [];

  if (spec.api === "images-edit") {
    return requestImagesEdit(spec, inputImagePaths, guideAssets);
  }

  if (activeBackend === "dall-e-3") {
    return requestDalleImage(spec);
  }

  const content = [
    { type: "input_text", text: spec.prompt },
    ...inputImagePaths.map((imagePath) => ({
      type: "input_image",
      image_url: toDataUrl(imagePath)
    }))
  ];

  const body = {
    model: responseModel,
    input: [{ role: "user", content }],
    tools: [
      {
        type: "image_generation",
        action: spec.mode,
        quality: spec.quality,
        size: spec.size,
        ...(spec.background ? { background: spec.background } : {}),
        ...(spec.mode === "edit" ? { input_fidelity: "high" } : {})
      }
    ]
  };

  try {
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const errorText = await response.text();
        if ((response.status === 429 || response.status >= 500) && attempt < 4) {
          await sleep(1500 * attempt);
          continue;
        }
        throw new Error(`OpenAI request failed for ${spec.id} with ${response.status}: ${errorText}`);
      }

      const payload = await response.json();
      const imageCall = Array.isArray(payload.output)
        ? payload.output.find((entry) => entry.type === "image_generation_call" && entry.result)
        : null;

      if (imageCall?.result) {
        return {
          base64: imageCall.result,
          revisedPrompt: imageCall.revised_prompt ?? null,
          responseId: payload.id ?? null,
          backend: "gpt-image"
        };
      }

      if (attempt < 4) {
        await sleep(1000 * attempt);
        continue;
      }

      throw new Error(`No image payload returned for ${spec.id}.`);
    }
  } catch (error) {
    const message = String(error?.message ?? error);
    if (activeBackend === "auto" && /organization must be verified/i.test(message)) {
      activeBackend = "dall-e-3";
      console.log("GPT Image is unavailable for this API org; falling back to dall-e-3 generation.");
      return requestDalleImage(spec);
    }
    throw error;
  }

  throw new Error(`Exhausted retries for ${spec.id}.`);
}

async function requestDalleImage(spec) {
  const prompt = spec.kind === "token"
    ? `${spec.prompt} Isolated on a pure white background with no border, no scenery, no ring, no emblem, no grid, no UI, no token frame, no trading-card layout, no pedestal, no base, and only a faint minimal ground shadow.`
    : (spec.fallbackPrompt ?? spec.prompt);

  const body = {
    model: "dall-e-3",
    prompt,
    size: spec.kind === "token" ? "1024x1024" : "1792x1024",
    quality: spec.quality === "high" ? "hd" : "standard",
    response_format: "b64_json"
  };

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errorText = await response.text();
      if ((response.status === 429 || response.status >= 500) && attempt < 4) {
        await sleep(1500 * attempt);
        continue;
      }
      throw new Error(`DALL-E request failed for ${spec.id} with ${response.status}: ${errorText}`);
    }

    const payload = await response.json();
    const imageEntry = Array.isArray(payload.data) ? payload.data[0] : null;
    if (imageEntry?.b64_json) {
      return {
        base64: imageEntry.b64_json,
        revisedPrompt: imageEntry.revised_prompt ?? null,
        responseId: null,
        backend: "dall-e-3"
      };
    }

    if (attempt < 4) {
      await sleep(1000 * attempt);
      continue;
    }

    throw new Error(`No image payload returned for ${spec.id}.`);
  }
  throw new Error(`Exhausted retries for ${spec.id}.`);
}

function writePng(filePath, base64) {
  ensureDir(filePath);
  fs.writeFileSync(filePath, Buffer.from(base64, "base64"));
}

function postprocess(spec, rawPath, backend, guideAssets = {}) {
  const outputPath = path.join(repoRoot, spec.outputPath);
  ensureDir(outputPath);

  if (spec.kind === "token") {
    const args = backend === "dall-e-3"
      ? [
          rawPath,
          "-fuzz", "18%",
          "-transparent", "white",
          "-trim",
          "+repage",
          "-resize", "860x860",
          "-gravity", "center",
          "-background", "none",
          "-extent", "1024x1024",
          outputPath
        ]
      : [
          rawPath,
          "-trim",
          "+repage",
          "-resize", "860x860",
          "-gravity", "center",
          "-background", "none",
          "-extent", "1024x1024",
          outputPath
        ];
    runMagick(args);
    return outputPath;
  }

  if (spec.kind === "prop") {
    runMagick([
      rawPath,
      "-trim",
      "+repage",
      "-resize", "440x440",
      "-gravity", "center",
      "-background", "none",
      "-extent", `${spec.targetWidth}x${spec.targetHeight}`,
      outputPath
    ]);
    return outputPath;
  }

  if (spec.kind === "map" && guideAssets.cropRegion) {
    const { x, y, width, height } = guideAssets.cropRegion;
    runMagick([
      rawPath,
      "-crop", `${width}x${height}+${x}+${y}`,
      "+repage",
      "-resize", `${spec.targetWidth}x${spec.targetHeight}!`,
      "-unsharp", "0x0.75+0.75+0.008",
      outputPath
    ]);
    return outputPath;
  }

  runMagick([
    rawPath,
    "-resize", `${spec.targetWidth}x${spec.targetHeight}!`,
    "-unsharp", "0x0.75+0.75+0.008",
    outputPath
  ]);
  return outputPath;
}

function generationSpec(overrides) {
  return {
    mode: "generate",
    size: "1024x1024",
    quality: "medium",
    background: "transparent",
    kind: "token",
    ...overrides
  };
}

function editSpec(overrides) {
  return {
    mode: "edit",
    size: "1536x1024",
    quality: "high",
    kind: "art",
    ...overrides
  };
}

const tokenStyle = "Full-body illustrated character portrait for a retro-future post-apocalyptic roleplaying game. One subject only, plain white background, no text, no symbols, no labels, no frame, no card layout, no watermark.";
const handoutStyle = "Player handout illustration on worn paper or salvage stock, moody but readable, with visual storytelling instead of dense text blocks.";

const specs = [
  editSpec({
    id: "module-cover",
    inputPath: "assets/module-cover.svg",
    outputPath: "assets/module-cover.png",
    guideSize: "1536x1024",
    targetWidth: 1400,
    targetHeight: 900,
    prompt: "Use the provided image as a composition guide and repaint it as dramatic retro pulp cover art for a Gamma World one-shot. Show the salvage village of Black Spring at dusk, menaced by a looming parn in the foreground while a cracked turquoise crystal shard glows over ancient ruins in the distance. Keep the core silhouettes and focal balance recognizable, make it cinematic and richly textured, and do not add title text, logos, or watermarks.",
    fallbackPrompt: "Dramatic splash illustration for a Gamma World adventure. At dusk, the salvage village of Black Spring huddles around a black-water condenser while a looming mutant beetle parn menaces the foreground and a cracked turquoise crystal glows over ancient ruins in the distance. Cinematic, painterly, richly textured, no title text, no logo, no watermark."
  }),
  editSpec({
    id: "black-spring-village-map",
    inputPath: "assets/maps/black-spring-village.svg",
    outputPath: "assets/maps/black-spring-village.png",
    api: "images-edit",
    imageModel: imagesEditModel,
    stripGuideText: true,
    guideSize: "1536x1024",
    padColor: "#aa8258",
    outputFormat: "png",
    kind: "map",
    targetWidth: 3000,
    targetHeight: 2200,
    prompt: "Use the provided image only as a strict orthographic top-down structure guide for a Foundry VTT battle map. Preserve the exact overall footprint, path flow, central spring placement, building footprints, gate positions, watchtower, goat pens, ash patch, and causeway so existing scene coordinates still line up. Repaint it as a beautiful Gamma World salvage village around a black-water condenser: dusty rust-brown earth, patched timber, scavenged sheet-metal roofs, black metallic water, readable walkways, subtle debris, strong contrast, tabletop-readable terrain. No text, no labels, no legend, no compass rose, no decorative border, no isometric angle.",
    fallbackPrompt: "Overhead battle map of Black Spring, a Gamma World salvage hamlet inside an irregular timber-and-scrap palisade around a central black-water condenser. Show a meeting hall near the center, a healer hut, granary, tinker yard, smithy, watchtower, goat pens, ash patch, west gate, old causeway, and clear dusty footpaths between them. Rust-brown wasteland palette, patched metal roofs, black metallic water, readable terrain, no labels, no legend, no grid."
  }),
  editSpec({
    id: "broken-reach-wilderness-map",
    inputPath: "assets/maps/broken-reach-wilderness.svg",
    outputPath: "assets/maps/broken-reach-wilderness.png",
    api: "images-edit",
    imageModel: imagesEditModel,
    stripGuideText: true,
    guideSize: "1536x1024",
    padColor: "#8d7252",
    outputFormat: "png",
    kind: "map",
    targetWidth: 3200,
    targetHeight: 2200,
    prompt: "Use the provided image only as a strict orthographic top-down structure guide for a Foundry VTT regional encounter map. Preserve the exact relative placement of Black Spring in the southwest, the black-water cut, scar road, Thornglass Orchard, Glasshive sinkhole, ridge, and main trails so scene coordinates stay aligned. Repaint it as a striking weird post-apocalyptic wilderness map with blasted scrubland, road scars, broken mirrored trees, dry gullies, salvage traces, and a faint glow around the sinkhole ruin. Clear route readability, no text, no labels, no title, no border, no grid, no angled perspective.",
    fallbackPrompt: "Overhead regional wilderness map of the Broken Reach in Gamma World. Put Black Spring in the southwest near a black-water cut, a scar road leading northeast through blasted scrubland, the Thornglass Orchard of broken mirrored trees in the east-central region, and the Glasshive sinkhole with ancient ruin glow in the northeast. Include ridge lines and obvious travel routes. No labels, no title text, no grid."
  }),
  editSpec({
    id: "glasshive-nest-map",
    inputPath: "assets/maps/glasshive-nest.svg",
    outputPath: "assets/maps/glasshive-nest.png",
    api: "images-edit",
    imageModel: imagesEditModel,
    stripGuideText: true,
    guideSize: "1536x1024",
    padColor: "#1d1917",
    outputFormat: "png",
    kind: "map",
    targetWidth: 2800,
    targetHeight: 2000,
    prompt: "Use the provided image only as a strict orthographic top-down structure guide for a Foundry VTT battle map. Preserve the exact chamber layout, relay entry, brood pits, feed trench, spine heap, alpha den, side cavern, and central relay-core chamber so existing scene coordinates still line up. Repaint it as a haunting parn nest inside a shattered relay bunker with broken industrial walls, chitin-scoured floors, amber brood resin, bone piles, feed channels, and an empty relay dais or socket in the center where a crystal could be placed as a separate object. Do not paint any large crystal, shard, or glowing monolith into the background image. Highly readable terrain, no text, no labels, no grid, no legend, no border, no isometric perspective.",
    fallbackPrompt: "Top-down nest map inside a shattered ancient relay bunker overrun by parns. Include a relay entry passage, multiple brood pits, a feed trench, a spine heap, an alpha den, a side cavern stash, and a central relay-core chamber with an empty pedestal or socket instead of a crystal. Broken industrial walls, chitin-scoured floors, amber brood resin, highly readable terrain, no labels, no grid."
  }),
  editSpec({
    id: "choir-shard-prop",
    inputPath: "assets/props/choir-shard.svg",
    outputPath: "assets/props/choir-shard.png",
    api: "images-edit",
    imageModel: imagesEditModel,
    guideSize: "1024x1024",
    size: "1024x1024",
    quality: "high",
    background: "transparent",
    outputFormat: "png",
    kind: "prop",
    targetWidth: 512,
    targetHeight: 512,
    prompt: "Use the provided image only as a loose silhouette and composition guide. Repaint it as a single alien crystal power cell for a retro-future Gamma World adventure: a rare Ancient energy core with faceted translucent sea-glass crystal, internal turquoise light, subtle arc filaments, fine metallic housings and emitter seams, and the feeling of dangerous salvage-grade technology. Make it painterly, luminous, strange, and beautiful. Isolated subject only on a transparent background. No frame, no border, no pedestal, no text, no icon style, no simple flat vector look, and no shovel-like silhouette."
  }),
  editSpec({
    id: "voss-trail-sketch",
    inputPath: "assets/handouts/voss-trail-sketch.svg",
    outputPath: "assets/handouts/voss-trail-sketch.png",
    guideSize: "1536x1024",
    targetWidth: 1400,
    targetHeight: 1000,
    quality: "medium",
    prompt: `${handoutStyle} Transform the provided rough field sketch into a convincing ranger's trail note showing the route from Black Spring to the Thornglass Orchard and then the Glasshive sinkhole. Keep the broad route and landmark composition recognizable, emphasize hand-drawn arrows, scratched margin marks, and survivalist urgency, and avoid large blocks of generated text.`,
    fallbackPrompt: `${handoutStyle} A ranger's trail sketch on battered paper showing a route from a salvage village to a mirrored orchard and then a dangerous sinkhole ruin. Hand-drawn arrows, scratched annotations, improvised symbols, survivalist urgency, no dense readable text.`
  }),
  editSpec({
    id: "pell-resonance-sketches",
    inputPath: "assets/handouts/pell-resonance-sketches.svg",
    outputPath: "assets/handouts/pell-resonance-sketches.png",
    guideSize: "1536x1024",
    targetWidth: 1200,
    targetHeight: 900,
    quality: "medium",
    prompt: `${handoutStyle} Transform the provided tinker notes into a vivid salvage-engineer handout with resonance wave diagrams around a cracked crystal, condenser readings, improvised measurement marks, and a strong weird-science feel. Preserve the overall composition, but do not rely on dense readable text.`,
    fallbackPrompt: `${handoutStyle} Salvage-engineer notebook page with resonance wave diagrams around a cracked turquoise crystal, condenser readings, improvised measurement marks, and weird-science energy. No dense readable text.`
  }),
  editSpec({
    id: "rellix-terms",
    inputPath: "assets/handouts/rellix-terms.svg",
    outputPath: "assets/handouts/rellix-terms.png",
    guideSize: "1536x1024",
    targetWidth: 1100,
    targetHeight: 850,
    quality: "medium",
    prompt: `${handoutStyle} Repaint the provided threat note as a dramatic bargain letter from a dangerous female orlen. Keep the same general parchment layout, add claw-scored trade glyphs, mirrored ink stains, and the looming presence of a two-headed huntress. Very little text, mostly visual storytelling.`,
    fallbackPrompt: `${handoutStyle} A threatening bargain letter on worn parchment from a dangerous two-headed female orlen huntress, with claw-scored trade glyphs, mirrored ink stains, and ominous visual storytelling. Very little readable text.`
  }),
  editSpec({
    id: "sunkey-prism-sketch",
    inputPath: "assets/handouts/sunkey-prism.svg",
    outputPath: "assets/handouts/sunkey-prism.png",
    guideSize: "1536x1024",
    targetWidth: 1200,
    targetHeight: 900,
    quality: "medium",
    prompt: `${handoutStyle} Repaint the provided salvage sketch into a polished field-note illustration of the Ancient Sunkey Prism: a faceted cylinder of impossible glass throwing clean reflected light. Keep the object centered and recognizable, with notes, arrows, and subtle reflected beams, but do not add large blocks of text.`,
    fallbackPrompt: `${handoutStyle} Salvager's field-note illustration of the Ancient Sunkey Prism, a faceted cylinder of impossible glass throwing clean reflected light, centered on the page with a few arrows and notes but no dense readable text.`
  }),
  generationSpec({
    id: "nara-quill",
    outputPath: "assets/tokens/pregens/nara-quill.png",
    quality: "high",
    prompt: `${tokenStyle} Nara Quill is a capable pure strain human scout and pathfinder in layered scavenger leathers with dust goggles, a compact laser pistol, a mono-knife, and a quietly suspicious expression. Lean, weathered, alert, and ready to move.`
  }),
  generationSpec({
    id: "brakka-siltclaw",
    outputPath: "assets/tokens/pregens/brakka-siltclaw.png",
    prompt: `${tokenStyle} Brakka Siltclaw is a badger-mutant humanoid shield-breaker with a thick build, striped muzzle, scrap lamellar armor, and a brutal scavenged spear. He should look like a moving argument with shoulders.`
  }),
  generationSpec({
    id: "ilex-nine-lives",
    outputPath: "assets/tokens/pregens/ilex-nine-lives.png",
    prompt: `${tokenStyle} Ilex Nine-Lives is a sly cat-mutant marksman with a patch cloak, scavenger bow, knife at the hip, sharp yellow eyes, and the expression of someone already planning the exit route.`
  }),
  generationSpec({
    id: "fenrick-reedpaw",
    outputPath: "assets/tokens/pregens/fenrick-reedpaw.png",
    prompt: `${tokenStyle} Fenrick Reedpaw is an otter-mutant salvage runner with quick hands, a spear, a tool harness, damp river-scout gear, and faint telekinetic salvage scraps floating around him.`
  }),
  generationSpec({
    id: "hollow-crane",
    outputPath: "assets/tokens/pregens/hollow-crane.png",
    prompt: `${tokenStyle} Hollow Crane is a heron-mutant seer and shock lancer: tall, avian, eerie, wearing faded traveler wraps and carrying a bone glaive while faint precognitive light ripples around him.`
  }),
  generationSpec({
    id: "unit-candle-9",
    outputPath: "assets/tokens/pregens/unit-candle-9.png",
    prompt: `${tokenStyle} Unit Candle-9 is a retro-futuristic medical robot with a sturdy perimeter chassis, articulated medic arms, service lights, repair satchel, and the vibe of a combat nurse with paperwork.`
  }),
  generationSpec({
    id: "sela-harrow",
    outputPath: "assets/tokens/villagers/sela-harrow.png",
    prompt: `${tokenStyle} Speaker Sela Harrow is the tough leader of Black Spring: a pragmatic pure strain human in layered dust gear, carrying a knife and the kind of posture that keeps a village from panicking.`
  }),
  generationSpec({
    id: "tern-voss",
    outputPath: "assets/tokens/villagers/tern-voss.png",
    prompt: `${tokenStyle} Captain Tern Voss is a hawk-mutant palisade captain with sharp eyes, feathered features, patched armor, a bow, and a field officer's tension.`
  }),
  generationSpec({
    id: "mother-brin",
    outputPath: "assets/tokens/villagers/mother-brin.png",
    prompt: `${tokenStyle} Mother Brin is an older healer from Black Spring with practical field wraps, medicine satchel, staff, stern eyes, and zero patience for dramatic bleeding.`
  }),
  generationSpec({
    id: "cobb-irontine",
    outputPath: "assets/tokens/villagers/cobb-irontine.png",
    prompt: `${tokenStyle} Cobb Irontine is a boar-mutant smith with tusks, hammer-scarred apron, forge gloves, broad frame, and the look of a person who repairs metal and attitudes.`
  }),
  generationSpec({
    id: "pell-mender",
    outputPath: "assets/tokens/villagers/pell-mender.png",
    prompt: `${tokenStyle} Pell Mender is a raccoon-mutant tinker surrounded by salvage tools, condenser gauges, wires, and sparks, equal parts competent mechanic and delighted menace.`
  }),
  generationSpec({
    id: "lantern-8",
    outputPath: "assets/tokens/villagers/lantern-8.png",
    prompt: `${tokenStyle} Lantern-8 is a water-tending utility robot with filtration arms, battered reservoir housing, maintenance lamps, and a mildly offended industrial faceplate.`
  })
].filter(matchesFilters);

async function generateOne(spec) {
  const outputAbsolute = path.join(repoRoot, spec.outputPath);
  if (!options.force && fs.existsSync(outputAbsolute)) {
    return { id: spec.id, outputPath: spec.outputPath, status: "skipped", reason: "exists" };
  }

  console.log(`Generating ${spec.id}...`);
  const guideAssets = prepareGuideAssets(spec);
  const image = await requestImage(spec, guideAssets);
  const rawPath = path.join(tempRoot, `${spec.id}-raw.png`);
  writePng(rawPath, image.base64);
  const finalPath = postprocess(spec, rawPath, image.backend, guideAssets);
  return {
    id: spec.id,
    outputPath: path.relative(repoRoot, finalPath),
    status: "generated",
    backend: image.backend,
    prompt: spec.prompt,
    revisedPrompt: image.revisedPrompt,
    responseId: image.responseId
  };
}

async function mapLimit(items, limit, iteratee) {
  const results = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await iteratee(items[index], index);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

const results = await mapLimit(specs, concurrency, generateOne);

const manifest = {
  generatedAt: new Date().toISOString(),
  responseModel,
  backend: activeBackend,
  concurrency,
  assets: results
};

ensureDir(manifestPath);
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

const generatedCount = results.filter((entry) => entry.status === "generated").length;
const skippedCount = results.filter((entry) => entry.status === "skipped").length;
console.log(`Asset generation complete. Generated ${generatedCount}, skipped ${skippedCount}.`);
