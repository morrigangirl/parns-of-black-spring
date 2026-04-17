import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateAllAssets } from "./generate-assets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const systemRoot = path.resolve(repoRoot, "../gamma-world-1e");
const dataRoot = "/Volumes/Creative/FoundryVTT/Data";
const worldId = "gamma-world-test";
const moduleId = "parns-of-black-spring";
const moduleTitle = "The Parns of Black Spring";
const packName = "black-spring-adventure";
const packLabel = moduleTitle;
const moduleLink = path.join(dataRoot, "modules", moduleId);
const worldPacksDir = path.join(dataRoot, "worlds", worldId, "packs");
const repoPackDir = path.join(repoRoot, "packs", packName);
const baseUrl = "http://127.0.0.1:30000";
const joinUrl = `${baseUrl}/join`;
const adminPassword = process.env.FOUNDRY_ADMIN_PASSWORD ?? "";
const userPassword = process.env.FOUNDRY_USER_PASSWORD ?? "";
const userId = "4XHrOK8LHN0LpKUD";
const foundryAppName = "Foundry Virtual Tabletop";
const foundryProcessMatch = "/Applications/Foundry Virtual Tabletop.app/Contents/MacOS/Foundry Virtual Tabletop";
const gridTypeSquare = 1;

const {
  SYSTEM_ID
} = await import(pathToFileURL(path.join(systemRoot, "module/config.mjs")).href);
const {
  buildMutationItemSource
} = await import(pathToFileURL(path.join(systemRoot, "module/mutation-rules.mjs")).href);
const {
  findMutationByName
} = await import(pathToFileURL(path.join(systemRoot, "module/tables/mutation-data.mjs")).href);
const {
  enrichEquipmentSystemData
} = await import(pathToFileURL(path.join(systemRoot, "module/equipment-rules.mjs")).href);
const {
  createPrototypeTokenSource,
  defaultPrototypeTokenOptions
} = await import(pathToFileURL(path.join(systemRoot, "module/token-defaults.mjs")).href);
const {
  chromium
} = await import(pathToFileURL(path.join(systemRoot, "node_modules/playwright/index.mjs")).href);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function htmlParagraphs(...parts) {
  return parts.filter(Boolean).map((text) => `<p>${text}</p>`).join("");
}

function htmlList(items) {
  return `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}

function absoluteModuleAsset(relativePath) {
  return `modules/${moduleId}/${relativePath}`;
}

function preferredRelativeAsset(relativePath) {
  const pngCandidate = relativePath.replace(/\.svg$/i, ".png");
  if (pngCandidate !== relativePath && fs.existsSync(path.join(repoRoot, pngCandidate))) {
    return pngCandidate;
  }
  return relativePath;
}

function moduleAsset(relativePath) {
  return absoluteModuleAsset(preferredRelativeAsset(relativePath));
}

function optionalModuleAsset(relativePath) {
  const resolved = preferredRelativeAsset(relativePath);
  return fs.existsSync(path.join(repoRoot, resolved)) ? absoluteModuleAsset(resolved) : null;
}

function mutationSource(name) {
  const definition = findMutationByName(name);
  if (!definition) throw new Error(`Unknown mutation "${name}".`);
  return buildMutationItemSource(definition, { rng: () => 0 });
}

function weaponSource({
  name,
  weaponClass,
  damage,
  attackType,
  short = 0,
  medium = 0,
  long = 0,
  effect = {},
  traits = {},
  description = "",
  ammo = { current: 0, max: 0, consumes: false },
  rof = 1,
  weight = 0,
  equipped = true
}) {
  const source = {
    name,
    type: "weapon",
    img: "icons/svg/sword.svg",
    system: {
      weaponClass,
      damage: { formula: damage, type: attackType === "energy" ? "energy" : "physical" },
      range: { short, medium, long },
      attackType,
      rof,
      ammo,
      effect: {
        mode: effect.mode ?? "damage",
        formula: effect.formula ?? "",
        status: effect.status ?? "",
        notes: effect.notes ?? ""
      },
      traits: {
        tag: traits.tag ?? "",
        deflectAc2Hits: traits.deflectAc2Hits ?? 0,
        deflectAc1Hits: traits.deflectAc1Hits ?? 0,
        bypassesForceField: !!traits.bypassesForceField,
        requiresNoForceField: !!traits.requiresNoForceField,
        nonlethal: !!traits.nonlethal
      },
      quantity: 1,
      weight,
      equipped,
      description: { value: description }
    }
  };
  enrichEquipmentSystemData(source);
  return source;
}

function armorSource({
  name,
  acValue,
  armorType = "medium",
  dxPenalty = 0,
  weight = 0,
  description = "",
  equipped = true
}) {
  const source = {
    name,
    type: "armor",
    img: "icons/svg/holy-shield.svg",
    system: {
      acValue,
      armorType,
      dxPenalty,
      quantity: 1,
      weight,
      equipped,
      description: { value: description }
    }
  };
  enrichEquipmentSystemData(source);
  return source;
}

function gearSource({
  name,
  quantity = 1,
  weight = 0,
  tech = "none",
  description = "",
  action = {}
}) {
  const source = {
    name,
    type: "gear",
    img: "icons/svg/item-bag.svg",
    system: {
      quantity,
      weight,
      tech,
      action: {
        mode: action.mode ?? "none",
        damageFormula: action.damageFormula ?? "",
        saveType: action.saveType ?? "",
        intensityFormula: action.intensityFormula ?? "",
        radius: action.radius ?? 0,
        durationFormula: action.durationFormula ?? "",
        acDelta: action.acDelta ?? 0,
        toHitDelta: action.toHitDelta ?? 0,
        status: action.status ?? "",
        consumeQuantity: action.consumeQuantity ?? 0,
        ongoing: !!action.ongoing,
        notes: action.notes ?? ""
      },
      description: { value: description }
    }
  };
  enrichEquipmentSystemData(source);
  return source;
}

function actorSystem({
  type = "humanoid",
  animalForm = "",
  level = 1,
  movement = 120,
  alliance = "",
  role = "adventurer",
  speech = "Common",
  baseAc = 10,
  naturalAttackName = "Natural Attack",
  naturalAttackDamage = "1d3",
  stats,
  hp,
  biography = "",
  appearance = "",
  notes = "",
  languages = null,
  literacy = "",
  encounter = {},
  robotics = {}
}) {
  return {
    details: {
      type,
      animalForm,
      level,
      xp: 0,
      movement,
      alliance,
      role,
      speech,
      creatureClass: ""
    },
    attributes: Object.fromEntries(
      Object.entries(stats).map(([key, value]) => [key, { value, mod: 0, save: 0 }])
    ),
    combat: {
      baseAc,
      naturalAttack: {
        name: naturalAttackName,
        damage: naturalAttackDamage
      }
    },
    resources: {
      hp: { base: hp, value: hp, max: hp, formula: "@attributes.cn.value d6" },
      ac: baseAc,
      mentalResistance: stats.ms,
      radResistance: stats.cn,
      poisonResistance: stats.cn
    },
    biography: {
      value: biography,
      appearance,
      notes
    },
    social: {
      languages: languages ?? (type === "robot" ? "Common, machine cant" : "Common"),
      literacy,
      relatives: "",
      homeRegion: "Black Spring",
      reputation: 0
    },
    encounter: {
      reactionModifier: encounter.reactionModifier ?? 0,
      surpriseModifier: encounter.surpriseModifier ?? 0,
      morale: encounter.morale ?? 0,
      intelligence: encounter.intelligence ?? "auto",
      cannotBeSurprised: encounter.cannotBeSurprised ?? false
    },
    robotics: {
      isRobot: type === "robot",
      mode: type === "robot" ? "programmed" : "inactive",
      chassis: robotics.chassis ?? "",
      identifier: robotics.identifier ?? "",
      controller: robotics.controller ?? "",
      powerSource: type === "robot" ? (robotics.powerSource ?? "broadcast") : "none",
      powerCurrent: type === "robot" ? (robotics.powerCurrent ?? Math.max(10, Math.floor(hp / 2))) : 0,
      powerMax: type === "robot" ? (robotics.powerMax ?? Math.max(10, Math.floor(hp / 2))) : 0,
      broadcastCapable: type === "robot" ? (robotics.broadcastCapable ?? true) : false,
      backupHours: robotics.backupHours ?? 0,
      repairDifficulty: type === "robot" ? (robotics.repairDifficulty ?? 12) : 0,
      malfunction: robotics.malfunction ?? ""
    },
    chargen: {
      rolled: true,
      statMethod: "manual",
      mutationMethod: "chosen",
      mutationsRolled: false
    }
  };
}

function actorSource({
  name,
  actorType = "character",
  tokenPath,
  system,
  items = [],
  flags = {}
}) {
  const img = tokenPath;
  return {
    name,
    type: actorType,
    img,
    prototypeToken: createPrototypeTokenSource(defaultPrototypeTokenOptions(
      { name, type: actorType, img },
      { textureSrc: tokenPath }
    )),
    flags: {
      [moduleId]: {
        managed: true,
        ...flags
      }
    },
    system,
    items: items.map((item) => clone(item))
  };
}

function journalPage(name, content) {
  return {
    name,
    type: "text",
    text: {
      content,
      format: 1
    }
  };
}

function journalImagePage(name, src, caption = "") {
  return {
    name,
    type: "image",
    src,
    image: {
      caption
    },
    title: {
      show: true,
      level: 1
    }
  };
}

function sceneSource({
  name,
  img,
  width,
  height,
  backgroundColor,
  folder
}) {
  return {
    name,
    folder,
    navigation: true,
    background: {
      src: img
    },
    width,
    height,
    padding: 0.08,
    initial: {
      x: Math.round(width / 2),
      y: Math.round(height / 2),
      scale: 0.18
    },
    backgroundColor,
    tokenVision: true,
    grid: {
      type: gridTypeSquare,
      size: 100,
      style: "solidLines",
      thickness: 1,
      color: "#000000",
      alpha: 0.16,
      distance: 10,
      units: "ft"
    },
    environment: {
      darknessLevel: 0,
      globalLight: {
        enabled: true,
        alpha: 0.15,
        bright: false,
        color: null,
        coloration: 0,
        luminosity: 0.1,
        saturation: 0,
        contrast: 0,
        shadows: 0,
        darkness: {
          min: 0,
          max: 1
        }
      }
    },
    flags: {
      [moduleId]: {
        managed: true
      }
    }
  };
}

function buildCustomActors() {
  const token = (relativePath) => moduleAsset(relativePath);

  const scoutKnife = weaponSource({
    name: "Scout Knife",
    weaponClass: 1,
    damage: "1d4",
    attackType: "melee",
    description: htmlParagraphs("A short mono-edged utility knife sharpened for field work.")
  });
  const scrapSpear = weaponSource({
    name: "Scrap Spear",
    weaponClass: 2,
    damage: "1d6",
    attackType: "melee",
    description: htmlParagraphs("A balanced spear with a scavenged alloy head.")
  });
  const bow = weaponSource({
    name: "Scavenger Bow",
    weaponClass: 5,
    damage: "1d6",
    attackType: "ranged",
    short: 60,
    medium: 120,
    long: 180,
    description: htmlParagraphs("A sinew-backed bow sized for desperate people with steady hands.")
  });
  const glaive = weaponSource({
    name: "Bone Glaive",
    weaponClass: 3,
    damage: "1d8",
    attackType: "melee",
    description: htmlParagraphs("A long haft tipped with razor fossil bone.")
  });
  const laserPistol = weaponSource({
    name: "Laser Pistol",
    weaponClass: 13,
    damage: "5d6",
    attackType: "energy",
    short: 100,
    medium: 150,
    long: 200,
    description: htmlParagraphs("Reliable Ancient sidearm with a cracked but functioning emitter."),
    ammo: { current: 10, max: 10, consumes: false },
    traits: { tag: "laser", deflectAc2Hits: 1, deflectAc1Hits: 2 }
  });
  const laserCarbine = weaponSource({
    name: "Laser Carbine",
    weaponClass: 13,
    damage: "5d6",
    attackType: "energy",
    short: 150,
    medium: 240,
    long: 320,
    description: htmlParagraphs("Compact salvage-rigged laser carbine with a stable output coil."),
    ammo: { current: 12, max: 12, consumes: false },
    traits: { tag: "laser", deflectAc2Hits: 1, deflectAc1Hits: 2 }
  });
  const shockBaton = weaponSource({
    name: "Shock Baton",
    weaponClass: 2,
    damage: "1d6",
    attackType: "melee",
    effect: {
      mode: "stun",
      status: "unconscious",
      notes: "On a solid hit the target may be left reeling or unconscious at the referee's discretion."
    },
    description: htmlParagraphs("Civil-order tool now mostly used to discourage beetles and thieves.")
  });
  const smithHammer = weaponSource({
    name: "Forge Hammer",
    weaponClass: 2,
    damage: "1d6",
    attackType: "melee",
    description: htmlParagraphs("Not subtle, not elegant, perfectly sincere.")
  });

  const scoutCoat = armorSource({
    name: "Scout Coat",
    acValue: 8,
    armorType: "light",
    description: htmlParagraphs("Layered hides, scavenged plates, and enough pockets to start a small feud.")
  });
  const lamellarHarness = armorSource({
    name: "Lamellar Harness",
    acValue: 7,
    armorType: "medium",
    dxPenalty: 1,
    description: htmlParagraphs("Cord-tied plates and beetle shell scales over thick leather.")
  });
  const patchCloak = armorSource({
    name: "Patch Cloak",
    acValue: 9,
    armorType: "light",
    description: htmlParagraphs("A weatherproof cloak lined with stitched scrap panels.")
  });
  const boilerApron = armorSource({
    name: "Boiler Apron",
    acValue: 8,
    armorType: "light",
    description: htmlParagraphs("Smithing leathers that will stop sparks, glancing claws, and very little philosophy.")
  });

  const fieldKit = gearSource({
    name: "Field Kit",
    description: htmlParagraphs("Bandages, flares, cord, and two days of respectable lies about being prepared.")
  });
  const medSatchel = gearSource({
    name: "Medic Satchel",
    description: htmlParagraphs("Clean wraps, stimulants, splints, and herbal bitter chew for the shaken.")
  });
  const toolSatchel = gearSource({
    name: "Tool Satchel",
    description: htmlParagraphs("Spanners, wire, a lens, resin tape, and three screws that fit nothing useful.")
  });
  const repairRig = gearSource({
    name: "Repair Rig",
    tech: "iii",
    description: htmlParagraphs("Clamp arms and self-heating solder needles for patching metal and robot housings.")
  });
  const rationPouch = gearSource({
    name: "Ration Pouch",
    description: htmlParagraphs("Dried fungus cakes, bitter roots, and one last edible strip of jerked podog.")
  });

  const pregenActors = [
    actorSource({
      name: "Nara Quill",
      tokenPath: token("assets/tokens/pregens/nara-quill.svg"),
      flags: { role: "pregen" },
      system: actorSystem({
        type: "psh",
        level: 3,
        movement: 120,
        alliance: "Black Spring",
        role: "scout and pathfinder",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Knife or Fist",
        naturalAttackDamage: "1d3",
        stats: { ms: 13, in: 14, dx: 16, ch: 12, cn: 13, ps: 12 },
        hp: 34,
        biography: htmlParagraphs(
          "Nara grew up running messages and salvage between half-collapsed waystations on the old causeway. She learned early that ruins kill the proud first and the noisy second, which has left her quietly allergic to both habits.",
          "She drifted into Black Spring after guiding a caravan through sinkhole country and realizing the village had something rare: people competent enough to survive and stubborn enough to deserve help. Speaker Sela still treats her like hired trouble, which Nara finds fair.",
          "She knows the approaches to Black Spring better than anyone alive, keeps a mental map of old relay routes, and suspects the humming in the northeast is connected to a cache she never quite managed to open."
        ),
        appearance: htmlParagraphs(
          "A lean pure-strain human with weather-browned skin, a severe undercut, and the rest of her dark hair bound into a practical braid that never seems to snag on anything important.",
          "She dresses in layered scout leathers with a cracked pair of dust goggles at the throat, keeps her laser pistol spotless, and moves with the quiet patience of someone already measuring every exit."
        ),
        notes: htmlParagraphs(
          "Nara is ideal for a player who likes being the one who notices trouble first and decides whether the group walks into it anyway."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> dry humor, cautious competence, and a reflexive need to know where the doors are.",
          "<strong>What she wants:</strong> keep Black Spring from becoming another entry in the long list of places she arrived too late to save.",
          "<strong>Useful secret:</strong> she has seen old relay markings near the Glasshive before and never told Pell, mostly because she dislikes being volunteered."
        ])
      }),
      items: [scoutCoat, laserPistol, scoutKnife, fieldKit, rationPouch]
    }),
    actorSource({
      name: "Brakka Siltclaw",
      tokenPath: token("assets/tokens/pregens/brakka-siltclaw.svg"),
      flags: { role: "pregen" },
      system: actorSystem({
        type: "humanoid",
        animalForm: "Badger",
        level: 3,
        movement: 120,
        alliance: "Black Spring",
        role: "shield-breaker",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Claws",
        naturalAttackDamage: "1d4",
        stats: { ms: 12, in: 10, dx: 14, ch: 9, cn: 14, ps: 15 },
        hp: 36,
        biography: htmlParagraphs(
          "Brakka spent years with a badger burrow gang that lived by ambush, tunnel theft, and short life expectancy. He left after one too many raids where the loot was not worth the dead, and after one particularly ugly night he walked into Black Spring alone and offered Speaker Sela a simpler arrangement: let him work, and he would stop being a problem.",
          "He has been paying off that choice ever since by repairing breaches, lifting impossible loads, and throwing himself at anything that looks like it might break the wall before breakfast.",
          "Brakka pretends he does not care what the village thinks of him, but he knows every child who hides near the smithy to watch him work and would cheerfully maul anyone who made them run screaming."
        ),
        appearance: htmlParagraphs(
          "A broad-shouldered badger mutant with scar-striped fur, a split left ear, blunt digging claws, and a muzzle that makes every neutral expression look faintly threatening.",
          "He wears cord-lashed scrap lamellar over thick leather and carries himself like a battering ram that learned table manners under protest."
        ),
        notes: htmlParagraphs(
          "Brakka is the straightforward answer to most tactical questions and a fun choice for anyone who enjoys holding the line while everyone else gets elaborate."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> blunt honesty, dry contempt for cowards, surprising gentleness toward villagers and animals.",
          "<strong>What he wants:</strong> prove that Black Spring was right to let him stay.",
          "<strong>Complication:</strong> he recognizes old raider habits in other scavengers faster than he admits, because he used to have them."
        ])
      }),
      items: [lamellarHarness, scrapSpear, fieldKit, mutationSource("Heightened Strength"), mutationSource("Empathy")]
    }),
    actorSource({
      name: "Ilex Nine-Lives",
      tokenPath: token("assets/tokens/pregens/ilex-nine-lives.svg"),
      flags: { role: "pregen" },
      system: actorSystem({
        type: "humanoid",
        animalForm: "Cat",
        level: 3,
        movement: 130,
        alliance: "Black Spring",
        role: "stalker and marksman",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Claws",
        naturalAttackDamage: "1d4",
        stats: { ms: 11, in: 13, dx: 17, ch: 10, cn: 12, ps: 13 },
        hp: 30,
        biography: htmlParagraphs(
          "Ilex drifted through three caravan crews, two rigged card circles, and one regrettable rooftop cult before landing in Black Spring with a stolen bow, a bruised ego, and a very persuasive story about turning over a new leaf.",
          "Captain Tern Voss still does not trust him farther than a short fall, but Ilex keeps earning his place by spotting raiders first, climbing where nobody sensible would, and putting arrows into problems before they become larger problems.",
          "He plays the fool because people tell fools too much. Underneath the grin he is always listening, always counting, and always keeping one escape route in reserve."
        ),
        appearance: htmlParagraphs(
          "A rangy cat mutant with sandy mottled fur, amber eyes, a torn patch cloak, and a tail that gives away his mood faster than his mouth does.",
          "He favors light scavenger gear, fingerless gloves, and the kind of half-smile that implies either confidence or incoming property damage."
        ),
        notes: htmlParagraphs(
          "Ilex is for players who like speed, attitude, and solving problems from somewhere slightly above the rest of the party."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> flippant jokes, predatory focus once the shooting starts, and a strong dislike of cages in any form.",
          "<strong>What he wants:</strong> enough respect to stop needing charm as his backup weapon.",
          "<strong>Useful flaw:</strong> if there is a risky shortcut, he will at least consider it, usually with visible enthusiasm."
        ])
      }),
      items: [patchCloak, bow, scoutKnife, toolSatchel, mutationSource("Chameleon Powers"), mutationSource("Intuition")]
    }),
    actorSource({
      name: "Fenrick Reedpaw",
      tokenPath: token("assets/tokens/pregens/fenrick-reedpaw.svg"),
      flags: { role: "pregen" },
      system: actorSystem({
        type: "mutated-animal",
        animalForm: "Otter",
        level: 3,
        movement: 140,
        alliance: "Black Spring",
        role: "salvage runner",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Teeth and Knife",
        naturalAttackDamage: "1d4",
        stats: { ms: 12, in: 12, dx: 15, ch: 11, cn: 13, ps: 11 },
        hp: 32,
        biography: htmlParagraphs(
          "Fenrick grew up in culverts, flood tunnels, and half-submerged maintenance ducts where other people saw drowning hazards and he saw side doors. He learned salvage by touch, current, and instinct, which is either a gift or a terrible coping strategy depending on the ruin.",
          "Pell Mender recruited him after watching him extract a condenser valve from a collapsed sluice without electrocuting himself or anybody nearby, which in Black Spring counts as a sterling recommendation.",
          "Fenrick treats old infrastructure like a conversation worth continuing. Locks, hatches, and weird machinery all seem to bring out the same bright, dangerous curiosity in him."
        ),
        appearance: htmlParagraphs(
          "A sleek otter mutant with river-dark fur, quick black eyes, scarred hands, and a tool harness draped over waterproof wraps and patched scout gear.",
          "He always looks slightly damp, slightly amused, and one good idea away from crawling into somewhere nobody else wants to fit."
        ),
        notes: htmlParagraphs(
          "Fenrick fits a player who likes mobility, improvisation, and touching suspicious Ancient machinery with enough confidence to make everyone else nervous."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> cheerful curiosity, quick hands, and an inability to leave locked things alone.",
          "<strong>What he wants:</strong> find something in the Glasshive that proves the old world still has a few good surprises left.",
          "<strong>Party value:</strong> excellent scout for ruins, water routes, and weird salvage problems."
        ])
      }),
      items: [scoutCoat, scrapSpear, toolSatchel, mutationSource("Telekinesis"), mutationSource("Intuition")]
    }),
    actorSource({
      name: "Hollow Crane",
      tokenPath: token("assets/tokens/pregens/hollow-crane.svg"),
      flags: { role: "pregen" },
      system: actorSystem({
        type: "mutated-animal",
        animalForm: "Heron",
        level: 3,
        movement: 150,
        alliance: "Black Spring",
        role: "seer and shock lancer",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Beak",
        naturalAttackDamage: "1d4",
        stats: { ms: 14, in: 12, dx: 14, ch: 9, cn: 12, ps: 12 },
        hp: 30,
        biography: htmlParagraphs(
          "Hollow Crane spent years wandering with a ragged band of shrine-keepers, omen readers, and harmless frauds until his visions started being inconveniently accurate. He left when people began asking him for certainty instead of warning.",
          "The black spring drew him to Black Spring because its humming felt like a voice caught under stone. He has stayed because Mother Brin tolerates him, the villagers have learned that his bad moods are often justified, and the future around the village keeps twitching in ugly directions.",
          "He does not think of himself as mystical so much as attentive. Unfortunately, paying attention in Gamma World often looks exactly like prophecy."
        ),
        appearance: htmlParagraphs(
          "A tall, reed-thin heron mutant with ash-white feathers, long limbs, pale eyes, and a posture so still it reads as unsettling until he suddenly moves.",
          "He wears faded traveler wraps, bone charms, and old talisman cords around a bone glaive polished by constant use rather than vanity."
        ),
        notes: htmlParagraphs(
          "Hollow Crane is excellent for players who enjoy eerie flavor, battlefield mobility, and saying one unnervingly accurate thing per scene."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> speaks rarely, notices too much, and delivers observations as if they are weather reports.",
          "<strong>What he wants:</strong> understand whether the Choir Shard is a machine, an oracle, or merely one more dangerous mistake from the old world.",
          "<strong>Useful trait:</strong> he is calmer under weird circumstances than under ordinary conversation."
        ])
      }),
      items: [patchCloak, glaive, medSatchel, mutationSource("Telekinetic Flight"), mutationSource("Precognition")]
    }),
    actorSource({
      name: "Unit Candle-9",
      tokenPath: token("assets/tokens/pregens/unit-candle-9.svg"),
      flags: { role: "pregen" },
      system: actorSystem({
        type: "robot",
        level: 4,
        movement: 110,
        alliance: "Black Spring",
        role: "field medic and perimeter unit",
        speech: "Common, maintenance cant",
        baseAc: 10,
        naturalAttackName: "Servo Grip",
        naturalAttackDamage: "1d6",
        stats: { ms: 11, in: 13, dx: 14, ch: 8, cn: 16, ps: 15 },
        hp: 42,
        biography: htmlParagraphs(
          "Unit Candle-9 was recovered from a collapsed medical outpost with most of its triage staff long dead and half its directive stack corrupted by dust, impact, and time. Black Spring's tinkerers revived it expecting spare parts and instead got a fully opinionated medic with a professional horror of preventable casualties.",
          "It adopted the village as an assigned care cohort and has been attempting to keep everyone alive with equal parts battlefield medicine, perimeter discipline, and administrative disappointment.",
          "Large parts of its memory are still fragmented. Candle-9 occasionally recites old emergency protocols or references facilities nobody has heard of, then goes very still as if listening for ghosts in a radio band only it can hear."
        ),
        appearance: htmlParagraphs(
          "A sturdy retro-future medical robot with white ceramic panels worn through to alloy beneath, amber service lights, telescoping medic arms, and a chassis built to shove casualties out of danger whether they agree or not.",
          "Its exterior is patched with village repairs, hand-stamped inventory tags, and practical field modifications that somehow make it look even more official."
        ),
        notes: htmlParagraphs(
          "Candle-9 is the pick for someone who wants durable support, clinical deadpan, and the chance to threaten monsters with compliance language."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> formal speech, oddly sincere bedside manner, and immediate irritation at sloppy procedure.",
          "<strong>What it wants:</strong> keep Black Spring off the casualty ledger and recover enough lost memory to understand what kind of facility built it.",
          "<strong>Fun angle:</strong> its compassion is real; it is simply delivered with all the warmth of a stamped requisition form."
        ]),
        robotics: {
          chassis: "Medic-Perimeter Chassis",
          identifier: "CANDLE-9",
          controller: "Local heuristics",
          powerCurrent: 24,
          powerMax: 24,
          backupHours: 12,
          repairDifficulty: 12
        }
      }),
      items: [lamellarHarness, laserCarbine, shockBaton, repairRig, medSatchel]
    })
  ];

  const villagerActors = [
    actorSource({
      name: "Speaker Sela Harrow",
      tokenPath: token("assets/tokens/villagers/sela-harrow.svg"),
      flags: { role: "villager" },
      system: actorSystem({
        type: "psh",
        level: 2,
        movement: 120,
        alliance: "Black Spring",
        role: "village speaker",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Knife",
        naturalAttackDamage: "1d3",
        stats: { ms: 14, in: 13, dx: 11, ch: 15, cn: 12, ps: 10 },
        hp: 24,
        biography: htmlParagraphs(
          "Sela Harrow did not inherit Black Spring so much as refuse to let it collapse. Years of trading with scavengers, smugglers, and hopeful idiots taught her that survival is mostly a matter of spotting lies early and pricing desperation correctly.",
          "She runs the village by consensus when time allows and by blunt instruction when it does not. People grumble about her decisions right up until they notice she was right again, at which point they begin grumbling about her tone instead.",
          "The recent parn raids have her balancing three disasters at once: frightened villagers, thinning stores, and the risk that one more bad dusk turns practical fear into panic. She is tired, very alert, and in no mood for heroics that create extra funerals."
        ),
        appearance: htmlParagraphs(
          "A lean PSH woman in layered scavenged coats, polished brass tokens of office, and a weather-stained patch cloak that looks plain until you realize every repair was done with careful hands and expensive thread.",
          "Her face is narrow, sun-marked, and usually set in a level expression that can pass for patience right up until someone tests it. She carries a work knife like a tool, not a threat, which somehow makes it more convincing."
        ),
        notes: htmlParagraphs(
          "Sela wants the raids ended fast enough that Black Spring does not start making ugly choices about rationing, blame, or exile. She will back competent outsiders immediately if they present a workable plan and do not waste time performing confidence.",
          "Under pressure she becomes colder, more decisive, and less interested in anyone's pride. If the party dithers while villagers are dying, she starts assigning tasks instead of asking nicely."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> measured voice, dry bargaining humor, and a habit of ending bad arguments by naming the actual problem.",
          "<strong>What she wants:</strong> protect Black Spring, keep the condenser intact, and avoid losing authority to fear.",
          "<strong>Adventure hook:</strong> Sela can authorize supplies, guides, and broad discretion if the party commits to taking the fight to the Glasshive.",
          "<strong>Pressure point:</strong> casualties among children or damage to the water system push her from practical to ruthless very quickly."
        ])
      }),
      items: [patchCloak, scoutKnife, fieldKit]
    }),
    actorSource({
      name: "Captain Tern Voss",
      tokenPath: token("assets/tokens/villagers/tern-voss.svg"),
      flags: { role: "villager" },
      system: actorSystem({
        type: "humanoid",
        animalForm: "Hawk",
        level: 2,
        movement: 120,
        alliance: "Black Spring",
        role: "palisade captain",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Talons",
        naturalAttackDamage: "1d4",
        stats: { ms: 11, in: 12, dx: 15, ch: 10, cn: 13, ps: 12 },
        hp: 28,
        biography: htmlParagraphs(
          "Tern Voss keeps Black Spring alive by assuming every wall will fail eventually and every guard will make the wrong call at least once. That grim little philosophy has made him an excellent captain and a deeply unrelaxing person to share a meal with.",
          "He came to the village after too many miles as a caravan outrider and too many skirmishes in places where leadership meant shouting at survivors. Black Spring offered him a wall worth defending and people stubborn enough to learn, so he stayed.",
          "The raids have confirmed his least favorite theory: the parns are not acting like animals or raiders operating on opportunity. Something is driving them with purpose, and he wants the source found before the next attack lands on a night he cannot blunt."
        ),
        appearance: htmlParagraphs(
          "A hawk-featured humanoid with a rangy frame, close-bound feathers along his forearms, and amber eyes that keep measuring sight lines even while he pretends to be listening.",
          "His lamellar harness is clean, repaired, and stripped of decoration. Voss looks like a man who distrusts excess weight, excess words, and excess optimism in exactly that order."
        ),
        notes: htmlParagraphs(
          "Voss respects competence faster than charm. He becomes an ally the moment the party proves they can follow a plan under pressure, and a problem the moment they improvise with villagers' lives.",
          "In a crisis he defaults to triage: hold the wall, cover civilians, deny the enemy bright salvage, then count bodies later with visible self-disgust."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> clipped sentences, tactical observations offered as if everyone should already have noticed them, and approval so faint it barely qualifies as a weather event.",
          "<strong>What he wants:</strong> locate the raid route, fortify the weak approach, and stop bleeding defenders to a threat nobody understands yet.",
          "<strong>Adventure hook:</strong> he provides the trail sketch and can brief the party on likely ambush points and the rear route into the ruins.",
          "<strong>Pressure point:</strong> losing sentries under his command hits him hard and makes him much harsher about risk."
        ])
      }),
      items: [lamellarHarness, bow, scrapSpear]
    }),
    actorSource({
      name: "Mother Brin",
      tokenPath: token("assets/tokens/villagers/mother-brin.svg"),
      flags: { role: "villager" },
      system: actorSystem({
        type: "psh",
        level: 2,
        movement: 120,
        alliance: "Black Spring",
        role: "healer",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Staff",
        naturalAttackDamage: "1d4",
        stats: { ms: 13, in: 13, dx: 10, ch: 14, cn: 12, ps: 9 },
        hp: 22,
        biography: htmlParagraphs(
          "Mother Brin has served as Black Spring's healer long enough that half the village claims she delivered them, stitched them, or threatened them back to health personally. All three are probably true.",
          "She came out of older settlement roads with satchels full of medical salvage, folk remedies, and the rare talent of knowing which Ancient supplies still work and which ones will kill you with confidence. Black Spring learned quickly that Brin's bedside manner is optional but her competence is not.",
          "The wounded from the recent raids all describe the same detail: a hum in the jaw and teeth, like metal singing somewhere far underground. Brin dislikes mysteries inside the body, and she would very much like someone to go break the source."
        ),
        appearance: htmlParagraphs(
          "A broad-shouldered older woman wrapped in practical shawls, sun-faded wraps, and a healer's apron marked with old tincture stains that no washing has ever quite defeated.",
          "Her gray hair is braided tight and pinned out of the way, and her eyes have the calm, assessing look of someone who has already decided whether you need soup, stitches, or a lecture."
        ),
        notes: htmlParagraphs(
          "Brin wants the raids stopped, but more specifically she wants the strange resonance source identified before it starts doing something worse than agitating parns. She is quicker than most villagers to believe the problem is technological or mutational, not supernatural.",
          "When people panic, Brin gets sharper rather than softer. She can steady a room, shame a coward, and hand out practical tasks with the authority of someone nobody sensible argues with while bleeding."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> blunt compassion, dry medical analogies, and zero tolerance for melodrama when triage is underway.",
          "<strong>What she wants:</strong> protect the vulnerable, understand the resonance effect, and keep fear from turning the village cruel.",
          "<strong>Adventure hook:</strong> she can point the party toward the northeast hum and explain the evidence linking dead parn barbs to the sinkhole.",
          "<strong>Pressure point:</strong> if healers or supplies are threatened, Brin becomes frighteningly direct about priorities."
        ])
      }),
      items: [patchCloak, medSatchel, mutationSource("Intuition")]
    }),
    actorSource({
      name: "Cobb Irontine",
      tokenPath: token("assets/tokens/villagers/cobb-irontine.svg"),
      flags: { role: "villager" },
      system: actorSystem({
        type: "humanoid",
        animalForm: "Boar",
        level: 2,
        movement: 110,
        alliance: "Black Spring",
        role: "smith",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Tusks",
        naturalAttackDamage: "1d4",
        stats: { ms: 9, in: 11, dx: 10, ch: 9, cn: 14, ps: 15 },
        hp: 30,
        biography: htmlParagraphs(
          "Cobb Irontine is the sort of smith every salvage village needs and every argument eventually circles back to. If it hinges, holds an edge, carries load, or keeps raiders out, Cobb has probably repaired it with profanity and excellent technique.",
          "He was born in a boar-blood line that solved many problems by charging them, but years at the forge taught him that patience applied with enough heat can be just as destructive. He still prefers a direct approach; he is simply more selective now about what deserves the hammer.",
          "The parns' fixation on polished metal has made Cobb's shop a repeated target, which he considers insulting on both practical and artistic grounds. He badly wants the creatures dead or gone, preferably after they learn to regret damaging good work."
        ),
        appearance: htmlParagraphs(
          "A heavy-set boar-featured humanoid with soot worked into his hide, thick arms corded from years at the forge, and short tusks capped in scarred metal bands.",
          "He wears a patched boiler apron over work clothes that never quite stop smelling of oil and hot iron. Even at rest he looks built around the assumption that brute force is sometimes the polite option."
        ),
        notes: htmlParagraphs(
          "Cobb wants the party to solve the parn problem in a way that leaves Black Spring's defenses stronger, not merely repaired after the fact. He is skeptical of fancy plans until someone explains where the bolts, blades, and bodies go.",
          "In a fight or emergency he defaults to hard labor and harder language. Give him a barricade to raise or a gate to brace and he becomes immediately useful."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> gravel voice, practical questions, and compliments so grudging they sound like accusations.",
          "<strong>What he wants:</strong> keep the forge running, protect the palisade hardware, and punish whatever is drawing parns to worked metal.",
          "<strong>Adventure hook:</strong> Cobb can arm locals, reinforce doors, or point out which stores of bright alloy are most likely to attract another raid.",
          "<strong>Pressure point:</strong> damage to the forge or loss of crafted heirlooms makes this personal immediately."
        ])
      }),
      items: [boilerApron, smithHammer, toolSatchel]
    }),
    actorSource({
      name: "Pell Mender",
      tokenPath: token("assets/tokens/villagers/pell-mender.svg"),
      flags: { role: "villager" },
      system: actorSystem({
        type: "mutated-animal",
        animalForm: "Raccoon",
        level: 2,
        movement: 130,
        alliance: "Black Spring",
        role: "tinker",
        speech: "Common",
        baseAc: 10,
        naturalAttackName: "Tool Knife",
        naturalAttackDamage: "1d4",
        stats: { ms: 12, in: 14, dx: 14, ch: 10, cn: 11, ps: 10 },
        hp: 24,
        biography: htmlParagraphs(
          "Pell Mender is the reason Black Spring's condenser still works instead of being a sacred ruin surrounded by hopeful buckets. He has a salvage tinkerer's gift for coaxing bad machinery into one more useful season, usually by understanding it half a step better than it understands itself.",
          "As a raccoon-derived mutant, Pell combines nimble hands, compulsive curiosity, and a willingness to open housings clearly labeled with warning glyphs. The fact that he survives this pattern has done unfortunate things to his confidence.",
          "He was the first villager to realize the dusk raid pattern matched strange condenser readings, and he has been scribbling resonance notes ever since. Pell is excited in the way only a man standing near a terrible idea with a notebook can be."
        ),
        appearance: htmlParagraphs(
          "A quick-moving raccoon mutant with clever hands, ringed tail, smoke-dark fingerpads, and goggles that are always either on his forehead or missing while sitting on his head.",
          "His patched clothes are loaded with wire, chalk, springs, and tiny labeled pockets, and he smells faintly of ozone even before he starts showing off."
        ),
        notes: htmlParagraphs(
          "Pell wants the party to confirm his theory that some Ancient crystal or relay device in the sinkhole is driving the parns into a frenzy. He is brave enough to go near danger if science is involved and sensible enough to prefer that other people go first.",
          "During crisis scenes Pell talks faster, gestures wider, and becomes maddeningly correct about details nobody else wanted to notice."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> rapid speech, bright enthusiasm, and a tendency to say alarming technical things like they are good news.",
          "<strong>What he wants:</strong> preserve the condenser, prove the resonance link, and get a look at the culprit without dying embarrassingly.",
          "<strong>Adventure hook:</strong> Pell can provide the resonance sketches and identify the Choir Shard as something worth destroying, isolating, or hauling away with terrible consequences.",
          "<strong>Pressure point:</strong> damage to delicate equipment makes him frantic and distractible until someone refocuses him."
        ])
      }),
      items: [patchCloak, toolSatchel, repairRig, mutationSource("Electrical Generation")]
    }),
    actorSource({
      name: "Lantern-8",
      tokenPath: token("assets/tokens/villagers/lantern-8.svg"),
      flags: { role: "villager" },
      system: actorSystem({
        type: "robot",
        level: 2,
        movement: 90,
        alliance: "Black Spring",
        role: "well tender",
        speech: "Common, maintenance cant",
        baseAc: 10,
        naturalAttackName: "Utility Clamp",
        naturalAttackDamage: "1d4",
        stats: { ms: 10, in: 12, dx: 11, ch: 7, cn: 15, ps: 12 },
        hp: 32,
        biography: htmlParagraphs(
          "Lantern-8 was once an industrial service robot assigned to water purification, flow control, and maintenance oversight in a facility that no longer exists and was probably intolerable when it did. Black Spring woke it back up because they needed a machine that understood pumps more than they did.",
          "Since reactivation it has made itself indispensable by monitoring the spring, maintaining filters, and issuing increasingly specific complaints about contamination, pressure drift, and the moral character of algae. The villagers mostly translate its attitude as affection wearing steel boots.",
          "Lantern-8 has also logged low-frequency anomalies from the northeast and regards the pattern as an equipment problem large enough to include organic casualties. It does not consider this an acceptable maintenance environment."
        ),
        appearance: htmlParagraphs(
          "A squat, durable water-service robot with brass-caged lamps, a dented cylindrical torso, retractable filtration arms, and ceramic plating stained dark by years of mineral spray.",
          "Indicator lights blink across its chassis in patient amber rhythms until something offends it, at which point the whole unit seems to brighten with bureaucratic disappointment."
        ),
        notes: htmlParagraphs(
          "Lantern-8 wants stable water output, functioning filters, and fewer emergencies caused by biological improvisation. It is more helpful than warm, but it will commit itself fully to anyone protecting the spring infrastructure.",
          "When stressed, Lantern-8 becomes intensely procedural. That can be useful if the village needs triage assignments, but infuriating if someone wants flexibility in the middle of a crisis."
        ) + htmlList([
          "<strong>Roleplay cues:</strong> precise diction, passive-aggressive maintenance language, and occasional flashes of genuine concern disguised as process enforcement.",
          "<strong>What it wants:</strong> keep the spring operational, reduce system contamination, and stop the resonance source from degrading local equipment.",
          "<strong>Adventure hook:</strong> Lantern-8 can corroborate Pell's readings and emphasize that the disturbance is affecting machinery as well as living creatures.",
          "<strong>Pressure point:</strong> contamination of the water system or reckless handling of Ancient machinery makes it instantly severe."
        ]),
        robotics: {
          chassis: "Utility Water Chassis",
          identifier: "LANTERN-8",
          controller: "Black Spring commons",
          powerCurrent: 18,
          powerMax: 18,
          backupHours: 10,
          repairDifficulty: 10
        }
      }),
      items: [boilerApron, shockBaton, repairRig]
    })
  ];

  return { pregenActors, villagerActors };
}

function buildJournalEntries() {
  return [
    {
      name: "Adventure Overview",
      slug: "overview",
      audience: "gm",
      group: "gm",
      pages: [
        journalPage("Adventure Overview", htmlParagraphs(
          "<strong>Premise:</strong> Black Spring is a salvage hamlet built around a strange condenser that draws metallic black water from the earth. For the last three nights, parns have raided the village at dusk, carrying off livestock, bright metal, and anyone too slow near the palisade.",
          "The truth is buried in the <em>Glasshive</em>, an old relay bunker swallowed by a sinkhole to the northeast. A cracked relay crystal called the <strong>Choir Shard</strong> has begun emitting a subsonic pulse that enrages parns and draws them into a hive frenzy.",
          "A female orlen named <strong>Rellix of the Thornglass</strong> also haunts the area. She wants a polished Ancient prism the parns dragged into the nest. If the heroes recover it and hand it over, she will leave the region and spare Black Spring."
        ) + htmlList([
          "<strong>Act 1:</strong> Meet Black Spring, choose pregens or use the included villagers, and survive or anticipate the first parn raid.",
          "<strong>Act 2:</strong> Track the parns across the Broken Reach, deal with Rellix in the Thornglass Orchard, and decide whether to bargain or bluff.",
          "<strong>Act 3:</strong> Enter the Glasshive, seize the prism, resolve the Choir Shard, and decide whether the nest is purged, dispersed, or merely redirected at someone else's expense."
        ]) + htmlParagraphs(
          "<strong>Tone:</strong> Dusty, improvised, half-heroic, and faintly ridiculous in the way only Gamma World can manage without losing a limb.",
          "<strong>Estimated length:</strong> 1 session, roughly 3 to 5 hours depending on how much the group negotiates instead of setting beetles on fire."
        ))
      ]
    },
    {
      name: "Black Spring Gazetteer",
      slug: "gazetteer",
      audience: "gm",
      group: "gm",
      pages: [
        journalPage("Black Spring Gazetteer", htmlParagraphs(
          "Black Spring sits behind a patched timber palisade wrapped around an Ancient condenser yard. The spring water comes out black, metallic, and only mildly insulting to the tongue after filtering.",
          "The village survives by scavenging the old causeway, trapping in the scrub, and trading condenser water, repairs, and ammunition with travelers who know better than to ask where any of it originally came from."
        ) + htmlList([
          "<strong>Speaker Sela Harrow:</strong> Wants the raids stopped before the village loses nerve and starts losing people.",
          "<strong>Captain Tern Voss:</strong> Wants the parn routes found so the next raid can be met with spears instead of screaming.",
          "<strong>Mother Brin:</strong> Already suspects some outside influence because the wounded have complained of a humming in their teeth after each raid.",
          "<strong>Cobb Irontine:</strong> Has noticed the parns prefer bright alloys and polished salvage over food whenever both are available.",
          "<strong>Pell Mender:</strong> Swears the condenser gauges spike every dusk in time with the raids.",
          "<strong>Lantern-8:</strong> Logged low-frequency resonance from the northeast but translates it as 'annoying environmental singing.'"
        ]) + htmlParagraphs(
          "<strong>Rumors the villagers can provide:</strong> The parns come from the old sinkhole; something out there flashes at night; and a two-headed giant has been seen in the Thornglass Orchard but has not yet attacked the village directly."
        ))
      ]
    },
    {
      name: "Parn Attack Event",
      slug: "attack",
      audience: "gm",
      group: "gm",
      pages: [
        journalPage("Parn Attack Event", htmlParagraphs(
          "Use the included macro <strong>Trigger Parn Raid</strong> while the party is on the Black Spring Village scene. The hidden tokens are already placed.",
          "Wave 1 is a probing assault from the west gate and palisade shadows. Wave 2 is the ugly part: more parns breach toward the granary while the alpha surges toward the tinker yard and condenser path."
        ) + htmlList([
          "<strong>Wave 1 goals:</strong> Panic the village, cut down a guard, and test weak points in the wall.",
          "<strong>Wave 2 goals:</strong> Smash stored grain, scatter the defenders, and carry off bright salvage from Pell's yard.",
          "<strong>Complication:</strong> If the condenser yard is badly damaged, Black Spring will face a water crisis even if the parns are beaten back.",
          "<strong>Clue:</strong> Any careful examination of a dead parn reveals vibrating barbs and a faint rhythmic pulse whenever the wind turns from the northeast."
        ]) + htmlParagraphs(
          "If the heroes repel the raid decisively, Black Spring gives them guides, supplies, and permission to solve the problem before Speaker Sela loses the village to fear or Captain Tern solves it with a funeral and a bad idea."
        ))
      ]
    },
    {
      name: "Rellix of the Thornglass",
      slug: "rellix",
      audience: "gm",
      group: "gm",
      pages: [
        journalPage("Rellix of the Thornglass", htmlParagraphs(
          "<strong>Rellix</strong> is a female orlen with two minds and one very clear grievance. The parns dragged off a reflective Ancient prism from one of her caches in the sinkhole ruins, and she intends to recover it.",
          "She is dangerous, vain, and entirely willing to let Black Spring suffer if the village stands between her and what she wants. She is also practical enough to take a bargain that saves her effort."
        ) + htmlList([
          "<strong>What she wants:</strong> A polished cylinder called the <em>Sunkey Prism</em>, currently lodged in a side cavern near the Choir Shard chamber.",
          "<strong>What she offers:</strong> She leaves Black Spring, abandons her own plans to raid the village, and shares the location of a safer rear entrance into the Glasshive if treated with respect.",
          "<strong>What she will not do:</strong> Help fight inside the nest unless the party somehow convinces both of her minds that the crystal threatens her directly.",
          "<strong>Negotiation cue:</strong> One head speaks in curt, transactional Common; the other interrupts by telepathy with unsettlingly personal observations."
        ]) + htmlParagraphs(
          "If the party lies clumsily or tries to keep the prism after promising it, Rellix becomes a future problem. Gamma World is generous like that."
        )),
        journalImagePage(
          "Broken Reach Wilds",
          moduleAsset("assets/maps/broken-reach-wilderness.svg"),
          "Regional reference art for the march to the Thornglass Orchard and the Glasshive."
        )
      ]
    },
    {
      name: "The Glasshive and the Choir Shard",
      slug: "glasshive",
      audience: "gm",
      group: "gm",
      pages: [
        journalPage("The Glasshive and the Choir Shard", htmlParagraphs(
          "The Glasshive is an Ancient relay bunker split open by a sinkhole. The parns have turned its chambers into brood pits and salvage caches. They are not acting like a normal hunting cluster because the <strong>Choir Shard</strong> is still half-powered in the deepest chamber.",
          "The Shard projects a resonance that maddens the parns, agitates electronics, and gives nearby creatures metallic headaches. Even Black Spring's condenser is reacting to it.",
          "It now sits loose on a cracked relay cradle in the core chamber rather than fused into the floor, which means determined scavengers can drag it, shield it, or make the sort of regrettable decision that becomes local history."
        ) + htmlList([
          "<strong>Ending the threat:</strong> Destroy the Choir Shard, remove it, or isolate it under heavy shielding and rubble. Any of those options break the frenzy within a day or two.",
          "<strong>Treasure:</strong> The Sunkey Prism is kept in a side cavern because the parns like its reflected light. A stash of polished alloy plates and service canisters lies nearby.",
          "<strong>Parn Alpha:</strong> The alpha has nested closest to the Shard and is more aggressive, more durable, and a little too interested in the crystal's hum.",
          "<strong>Aftermath:</strong> If the prism goes to Rellix and the Shard is neutralized, the region stabilizes quickly. If the Shard survives, the raids or stranger symptoms return."
        ]) + htmlParagraphs(
          "If the players decide the best answer is to drag the crystal home and see what it does, the referee is warmly invited to take notes and enjoy the consequences."
        )),
        journalImagePage(
          "Glasshive Illustration",
          moduleAsset("assets/maps/glasshive-nest.svg"),
          "Concept art for the shattered relay bunker and the relay core chamber where the Choir Shard rests."
        )
      ]
    },
    {
      name: "Handout: Welcome to Black Spring",
      slug: "welcome",
      audience: "player",
      group: "handouts",
      pages: [
        journalPage("Welcome to Black Spring", htmlParagraphs(
          "Black Spring is a stubborn salvage village built around an Ancient condenser that pulls cold black water from the earth.",
          "The people here are practical, armed, and short on patience because giant beetles have been raiding the place at dusk for three nights running."
        ) + htmlList([
          "<strong>What everyone knows:</strong> the parns come from somewhere northeast of the village.",
          "<strong>What people whisper:</strong> something in the sinkhole country flashes at night and makes teeth ache.",
          "<strong>What Black Spring needs:</strong> someone competent, armed, and willing to walk toward the problem instead of away from it."
        ]) + htmlParagraphs(
          "Speaker Sela Harrow can brief the party. Captain Tern Voss has a rough trail sketch. Mother Brin says the raids don't feel natural."
        )),
        journalImagePage(
          "Black Spring Village",
          moduleAsset("assets/maps/black-spring-village.svg"),
          "Player-facing village reference map."
        )
      ]
    },
    {
      name: "Handout: Captain Voss's Trail Sketch",
      slug: "trail-sketch",
      audience: "player",
      group: "handouts",
      pages: [
        journalImagePage(
          "Captain Voss's Trail Sketch",
          moduleAsset("assets/handouts/voss-trail-sketch.svg"),
          "A rough field sketch showing the path from Black Spring to the Thornglass Orchard and the Glasshive Sinkhole."
        ),
        journalPage("Voss's Notes", htmlParagraphs(
          "Voss's sketch is rough but useful: the old scar road leads northeast, the Thornglass Orchard lies along the route, and the sinkhole beyond it is the likeliest source of the parn raids.",
          "He also marked a probable rear cut into the ruins in case the front approach looks like a good place to die."
        ))
      ]
    },
    {
      name: "Handout: Pell's Resonance Sketches",
      slug: "pell-sketches",
      audience: "player",
      group: "handouts",
      pages: [
        journalImagePage(
          "Pell's Resonance Sketches",
          moduleAsset("assets/handouts/pell-resonance-sketches.svg"),
          "Pell Mender's condenser notes and best guess about the source of the parns' frenzy."
        ),
        journalPage("Pell Explains the Humming", htmlParagraphs(
          "Pell thinks some kind of cracked relay crystal in the sinkhole is broadcasting a resonance that the parns can't ignore.",
          "Dead parn spines vibrate to the same rhythm, and Black Spring's condenser gauges spike in time with the raids."
        ))
      ]
    },
    {
      name: "Handout: Rellix's Terms",
      slug: "rellix-terms",
      audience: "player",
      group: "handouts",
      pages: [
        journalImagePage(
          "Rellix's Terms",
          moduleAsset("assets/handouts/rellix-terms.svg"),
          "What Rellix wants, stated with all the tenderness you would expect."
        ),
        journalPage("What Rellix Demands", htmlParagraphs(
          "Rellix wants the polished Sunkey Prism back from the parns.",
          "If the heroes recover it and give it to her, she swears to leave Black Spring alone and points out a safer rear approach into the Glasshive."
        ))
      ]
    },
    {
      name: "Handout: Sunkey Prism Sketch",
      slug: "sunkey-prism",
      audience: "player",
      group: "handouts",
      pages: [
        journalImagePage(
          "Sunkey Prism Sketch",
          moduleAsset("assets/handouts/sunkey-prism.svg"),
          "A sketch of the polished Ancient prism the parns dragged into the nest."
        ),
        journalPage("What the Prism Matters For", htmlParagraphs(
          "The Sunkey Prism is not causing the frenzy, but the parns have cached it near the Choir Shard because they are attracted to its reflected light.",
          "Rellix considers it hers. Whether that makes it hers is a philosophical debate best held after nobody is actively trying to kill you."
        ))
      ]
    }
  ];
}

function buildMacroCommand() {
  return `
const MODULE_ID = "${moduleId}";
const SCENE_NAME = "Black Spring Village";
const scene = game.scenes.find((entry) => entry.name === SCENE_NAME);
if (!scene) {
  ui.notifications.warn("Black Spring Village scene not found.");
  return;
}
const waveTokens = scene.tokens.filter((token) => Number(token.flags?.[MODULE_ID]?.attackWave || 0) > 0);
const hiddenWaves = [...new Set(waveTokens.filter((token) => token.hidden).map((token) => Number(token.flags?.[MODULE_ID]?.attackWave || 0)))]
  .filter((value) => value > 0)
  .sort((a, b) => a - b);
if (!hiddenWaves.length) {
  ui.notifications.info("All parn raid waves are already visible.");
  return;
}
const nextWave = hiddenWaves[0];
const updates = waveTokens
  .filter((token) => token.hidden && (Number(token.flags?.[MODULE_ID]?.attackWave || 0) === nextWave))
  .map((token) => ({ _id: token.id, hidden: false }));
await scene.updateEmbeddedDocuments("Token", updates);
ui.notifications.info(\`Revealed parn raid wave \${nextWave}.\`);
if (canvas.scene?.id === scene.id) {
  const focus = scene.tokens.find((token) => !token.hidden && (Number(token.flags?.[MODULE_ID]?.attackWave || 0) === nextWave));
  if (focus) {
    await canvas.animatePan({ x: focus.x + 50, y: focus.y + 50, scale: canvas.stage.scale.x });
  }
}
`.trim();
}

function buildWorldSeed() {
  const { pregenActors, villagerActors } = buildCustomActors();
  const wall = (coords, options = {}) => ({ coords, ...options });
  const door = (coords, options = {}) => wall(coords, { door: "door", ds: "closed", ...options });
  const wallChain = (points, options = {}) => points.slice(1).map((point, index) => wall([...points[index], ...point], options));

  const nestPerimeter = [
    [142, 330],
    [292, 214],
    [508, 166],
    [724, 170],
    [944, 194],
    [1126, 316],
    [1226, 382],
    [1450, 530],
    [1636, 542],
    [1826, 516],
    [2052, 358],
    [2290, 208],
    [2544, 226],
    [2706, 360],
    [2718, 472],
    [2608, 690],
    [2410, 798],
    [2130, 1002],
    [2090, 1124],
    [2140, 1360],
    [2222, 1484],
    [2226, 1698],
    [2148, 1814],
    [1930, 1878],
    [1774, 1834],
    [1546, 1694],
    [1368, 1650],
    [1122, 1652],
    [874, 1760],
    [548, 1842],
    [294, 1758],
    [154, 1566],
    [176, 1334],
    [274, 1120],
    [338, 980],
    [398, 790],
    [332, 572],
    [142, 330]
  ];

  const nestWalls = [
    ...wallChain(nestPerimeter),
    wall([538, 454, 950, 454]),
    wall([538, 454, 538, 684]),
    wall([538, 684, 950, 684]),
    wall([950, 454, 950, 578]),
    door([950, 578, 950, 670]),
    wall([950, 670, 950, 684]),
    wall([962, 564, 1234, 564]),
    wall([962, 564, 962, 596]),
    wall([962, 660, 962, 708]),
    wall([962, 708, 1210, 708]),
    wall([1234, 564, 1234, 648]),
    door([1234, 648, 1234, 706]),
    wall([1234, 706, 1234, 708]),
    wall([1210, 650, 1536, 650]),
    wall([1210, 854, 1536, 854]),
    wall([1536, 650, 1536, 742]),
    door([1536, 742, 1536, 826]),
    wall([1536, 826, 1536, 854]),
    wall([1536, 862, 1890, 862]),
    wall([1536, 862, 1536, 878]),
    wall([1536, 930, 1536, 1108]),
    wall([1890, 862, 1890, 1108]),
    wall([1536, 1108, 1838, 1108]),
    door([1838, 1108, 1890, 1108]),
    wall([1848, 1184, 1888, 1184]),
    wall([1960, 1184, 2084, 1184]),
    wall([1848, 1184, 1848, 1336]),
    wall([1848, 1336, 2084, 1336]),
    wall([2084, 1184, 2084, 1336]),
    wall([958, 606, 1230, 714]),
    wall([942, 646, 1214, 754]),
    wall([1531, 752, 1711, 888]),
    wall([1505, 788, 1685, 924]),
    wall([1894, 1064, 1974, 1176]),
    wall([1862, 1088, 1942, 1200]),
    wall([1288, 962, 1412, 828]),
    wall([1412, 828, 1536, 962]),
    wall([1536, 962, 1464, 1044]),
    wall([1364, 1048, 1288, 962])
  ];

  return {
    actors: {
      pregens: pregenActors,
      villagers: villagerActors
    },
    journals: buildJournalEntries(),
    macro: {
      name: "Trigger Parn Raid",
      type: "script",
      img: "icons/svg/dice-target.svg",
      command: buildMacroCommand()
    },
    coverImg: moduleAsset("assets/module-cover.svg"),
    sceneLinks: {
      village: { entrySlug: "welcome", pageName: "Welcome to Black Spring" },
      wilderness: { entrySlug: "trail-sketch", pageName: "Captain Voss's Trail Sketch" },
      nest: { entrySlug: "glasshive", pageName: "The Glasshive and the Choir Shard" }
    },
    sceneNotes: {
      village: [
        { x: 1440, y: 1022, text: "Black Spring", entrySlug: "welcome", pageName: "Welcome to Black Spring", icon: "icons/svg/book.svg" },
        { x: 612, y: 842, text: "Raid Route", entrySlug: "attack", pageName: "Parn Attack Event", icon: "icons/svg/d20-grey.svg" },
        { x: 1540, y: 986, text: "Condenser Hiss", entrySlug: "pell-sketches", pageName: "Pell's Resonance Sketches", icon: "icons/svg/light.svg" },
        { x: 1280, y: 1164, text: "Village Brief", entrySlug: "gazetteer", pageName: "Black Spring Gazetteer", icon: "icons/svg/book.svg" }
      ],
      wilderness: [
        { x: 544, y: 1458, text: "Trail Sketch", entrySlug: "trail-sketch", pageName: "Captain Voss's Trail Sketch", icon: "icons/svg/book.svg" },
        { x: 1780, y: 976, text: "Rellix", entrySlug: "rellix", pageName: "Rellix of the Thornglass", icon: "icons/svg/mystery-man.svg" },
        { x: 1780, y: 1040, text: "Her Terms", entrySlug: "rellix-terms", pageName: "Rellix's Terms", icon: "icons/svg/book.svg" },
        { x: 2612, y: 1148, text: "Glasshive", entrySlug: "glasshive", pageName: "The Glasshive and the Choir Shard", icon: "icons/svg/d20-grey.svg" }
      ],
      nest: [
        { x: 746, y: 582, text: "Rear Route", entrySlug: "trail-sketch", pageName: "Captain Voss's Trail Sketch", icon: "icons/svg/book.svg" },
        { x: 1228, y: 886, text: "Resonance Readings", entrySlug: "pell-sketches", pageName: "Pell's Resonance Sketches", icon: "icons/svg/light.svg" },
        { x: 2056, y: 924, text: "Prism Cache", entrySlug: "sunkey-prism", pageName: "Sunkey Prism Sketch", icon: "icons/svg/book.svg" }
      ]
    },
    sceneTiles: {
      nest: [
        {
          img: moduleAsset("assets/props/choir-shard.svg"),
          x: 1318,
          y: 860,
          width: 188,
          height: 188,
          alpha: 0.96,
          rotation: -6
        }
      ]
    },
    sceneWalls: {
      nest: nestWalls
    },
    antagonistArt: {
      parn: null,
      parnAlpha: null,
      rellix: null
    },
    scenes: {
      village: sceneSource({
        name: "Black Spring Village",
        img: moduleAsset("assets/maps/black-spring-village.svg"),
        width: 3000,
        height: 2200,
        backgroundColor: "#9f7b56"
      }),
      wilderness: sceneSource({
        name: "Broken Reach Wilds",
        img: moduleAsset("assets/maps/broken-reach-wilderness.svg"),
        width: 3200,
        height: 2200,
        backgroundColor: "#8d6e4d"
      }),
      nest: sceneSource({
        name: "Glasshive Nest",
        img: moduleAsset("assets/maps/glasshive-nest.svg"),
        width: 2800,
        height: 2000,
        backgroundColor: "#211916"
      })
    }
  };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, timeoutMs, label) {
  const started = Date.now();
  while ((Date.now() - started) < timeoutMs) {
    if (await check()) return;
    await delay(500);
  }
  throw new Error(`Timed out waiting for ${label}.`);
}

async function waitForServer(up) {
  await waitFor(async () => {
    try {
      const response = await fetch(baseUrl, { redirect: "manual" });
      return up ? response.status >= 200 : false;
    } catch (_error) {
      return up ? false : true;
    }
  }, 60000, up ? "Foundry server to start" : "Foundry server to stop");
}

function isFoundryAppRunning() {
  return spawnSync("pgrep", ["-f", foundryProcessMatch], { stdio: "ignore" }).status === 0;
}

async function ensureFoundryRunning() {
  if (isFoundryAppRunning()) {
    await waitForServer(true);
    return;
  }
  execFileSync("open", ["-a", foundryAppName]);
  await waitFor(() => isFoundryAppRunning(), 60000, "Foundry app to launch");
  await waitForServer(true);
}

async function restartFoundryApp() {
  if (!isFoundryAppRunning()) {
    await ensureFoundryRunning();
    return;
  }
  execFileSync("osascript", ["-e", `tell application "${foundryAppName}" to quit`]);
  await waitFor(() => !isFoundryAppRunning(), 60000, "Foundry application to quit");
  await waitForServer(false);
  execFileSync("open", ["-a", foundryAppName]);
  await waitFor(() => isFoundryAppRunning(), 60000, "Foundry application to relaunch");
  await waitForServer(true);
}

async function login(page) {
  async function authenticateAdminAndLaunchWorld() {
    if (!adminPassword) throw new Error("FOUNDRY_ADMIN_PASSWORD is required in the environment to launch the Foundry world.");
    const result = await page.evaluate(async ({ adminPassword, launchWorldId }) => {
      const adminResponse = await fetch("/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "adminPassword", adminPassword })
      });
      const adminBody = await adminResponse.text();
      const launchResponse = await fetch("/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "launchWorld", world: launchWorldId })
      });
      const launchBody = await launchResponse.text();
      return {
        adminStatus: adminResponse.status,
        adminBody,
        launchStatus: launchResponse.status,
        launchBody
      };
    }, { adminPassword, launchWorldId: worldId });
    if (result.adminStatus >= 400 || result.launchStatus >= 400 || result.launchBody.includes("\"error\"")) {
      throw new Error(`Unable to launch Foundry world ${worldId}: ${result.launchBody || result.adminBody}`);
    }
    await page.waitForTimeout(2500);
  }

  await page.goto(joinUrl, { waitUntil: "networkidle" });
  if (page.url().includes("/game")) return;
  const noActiveSession = await page.evaluate(() => {
    const error = document.querySelector(".error-details");
    return /no active game session/i.test(error?.textContent ?? "");
  });
  if (noActiveSession) {
    await authenticateAdminAndLaunchWorld();
    await page.goto(joinUrl, { waitUntil: "networkidle" });
  }
  try {
    await page.waitForFunction(() => {
      const select = document.querySelector('select[name="userid"]');
      return select instanceof HTMLSelectElement && [...select.options].some((option) => option.value);
    }, { timeout: 30000 });
  } catch (error) {
    await authenticateAdminAndLaunchWorld();
    await page.goto(joinUrl, { waitUntil: "networkidle" });
    await page.waitForFunction(() => {
      const select = document.querySelector('select[name="userid"]');
      return select instanceof HTMLSelectElement && [...select.options].some((option) => option.value);
    }, { timeout: 30000 });
  }
  const selectedUser = await page.evaluate((preferredId) => {
    const select = document.querySelector('select[name="userid"]');
    if (!(select instanceof HTMLSelectElement)) return "";
    const preferred = [...select.options].find((option) => option.value === preferredId);
    if (preferred?.value) {
      preferred.disabled = false;
      select.value = preferred.value;
      return preferred.value;
    }
    const fallback = [...select.options].find((option) => option.value && !option.disabled);
    if (fallback?.value) {
      select.value = fallback.value;
      return fallback.value;
    }
    return "";
  }, userId);
  if (!selectedUser) throw new Error("No enabled Foundry user is available on the join page.");
  await page.waitForSelector('input[name="password"]', { timeout: 30000 });
  if (userPassword) await page.fill('input[name="password"]', userPassword);
  await page.getByRole("button", { name: /Join Game Session/i }).click();
  await page.waitForURL("**/game", { timeout: 20000 });
  await page.waitForTimeout(3000);
}

async function withGamePage(callback) {
  await ensureFoundryRunning();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  try {
    await login(page);
    return await callback(page);
  } finally {
    await browser.close();
  }
}

function installModuleSymlink() {
  fs.mkdirSync(path.dirname(moduleLink), { recursive: true });
  try {
    const existing = fs.lstatSync(moduleLink);
    if (existing.isSymbolicLink() || existing.isDirectory()) fs.rmSync(moduleLink, { recursive: true, force: true });
  } catch (_error) {
    // Nothing to remove.
  }
  fs.symlinkSync(repoRoot, moduleLink, "dir");
}

function copyPackToRepo() {
  const sourceDir = path.join(worldPacksDir, packName);
  if (!fs.existsSync(sourceDir)) throw new Error(`Expected world pack not found at ${sourceDir}`);
  fs.rmSync(repoPackDir, { recursive: true, force: true });
  fs.cpSync(sourceDir, repoPackDir, { recursive: true });
}

const seed = buildWorldSeed();

async function buildAdventureContent(page) {
  return page.evaluate(async ({ moduleId, moduleTitle, packName, packLabel, systemId, seed }) => {
    const managedFlag = (source = {}) => ({
      ...(source.flags ?? {}),
      [moduleId]: {
        ...source.flags?.[moduleId],
        managed: true
      }
    });
    const htmlParagraphs = (...parts) => parts.filter(Boolean).map((text) => `<p>${text}</p>`).join("");
    const htmlList = (items) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

    const managedFolderNames = new Set([moduleTitle]);

    function applyTokenArt(source, artPath) {
      if (!artPath) return;
      source.img = artPath;
      source.prototypeToken = source.prototypeToken ?? {};
      source.prototypeToken.texture = {
        ...(source.prototypeToken.texture ?? {}),
        src: artPath
      };
      source.prototypeToken.randomImg = false;
    }

    const rootFolderTypes = ["Actor", "Scene", "JournalEntry", "Macro"];
    const existingRootFolders = game.folders.filter((folder) => managedFolderNames.has(folder.name) && rootFolderTypes.includes(folder.type));
    if (existingRootFolders.length) {
      await Folder.deleteDocuments(existingRootFolders.map((folder) => folder.id), {
        deleteSubfolders: true,
        deleteContents: true
      });
    }

    const strayCollections = ["Actor", "Scene", "JournalEntry", "Macro"];
    for (const documentName of strayCollections) {
      const collection = game.collections.get(documentName);
      const ids = collection.filter((doc) => doc.flags?.[moduleId]?.managed).map((doc) => doc.id);
      if (ids.length) {
        const cls = foundry.utils.getDocumentClass(documentName);
        await cls.deleteDocuments(ids);
      }
    }

    const existingPack = game.packs.get(`world.${packName}`);
    if (existingPack) await existingPack.deleteCompendium();

    const actorRoot = await Folder.create({ name: moduleTitle, type: "Actor", color: "#a86b3b", sorting: "a", flags: managedFlag() });
    const sceneRoot = await Folder.create({ name: moduleTitle, type: "Scene", color: "#2a6170", sorting: "a", flags: managedFlag() });
    const journalRoot = await Folder.create({ name: moduleTitle, type: "JournalEntry", color: "#76613c", sorting: "a", flags: managedFlag() });
    const macroRoot = await Folder.create({ name: moduleTitle, type: "Macro", color: "#37414f", sorting: "a", flags: managedFlag() });

    const pregenFolder = await Folder.create({ name: "Pregens", type: "Actor", folder: actorRoot.id, color: "#21536a", sorting: "a", flags: managedFlag() });
    const villagerFolder = await Folder.create({ name: "Villagers", type: "Actor", folder: actorRoot.id, color: "#6a5130", sorting: "a", flags: managedFlag() });
    const antagonistFolder = await Folder.create({ name: "Antagonists", type: "Actor", folder: actorRoot.id, color: "#6a3224", sorting: "a", flags: managedFlag() });
    const gmJournalFolder = await Folder.create({ name: "GM Briefing", type: "JournalEntry", folder: journalRoot.id, color: "#6d5638", sorting: "a", flags: managedFlag() });
    const handoutJournalFolder = await Folder.create({ name: "Player Handouts", type: "JournalEntry", folder: journalRoot.id, color: "#3c5d69", sorting: "a", flags: managedFlag() });

    const actorSources = [
      ...seed.actors.pregens.map((actor) => ({ ...actor, folder: pregenFolder.id, flags: managedFlag(actor) })),
      ...seed.actors.villagers.map((actor) => ({ ...actor, folder: villagerFolder.id, flags: managedFlag(actor) }))
    ];
    const createdCustomActors = await Actor.createDocuments(actorSources, { renderSheet: false });
    const actorByName = new Map(createdCustomActors.map((actor) => [actor.name, actor]));

    const monsterPack = game.packs.get(`${systemId}.monsters`);
    if (!monsterPack) throw new Error(`Monster compendium ${systemId}.monsters was not available.`);
    const monsterDocs = await monsterPack.getDocuments();
    const sourceByName = Object.fromEntries(monsterDocs.map((doc) => [doc.name, doc.toObject()]));

    const parnSource = sourceByName["Parn"];
    const orlenSource = sourceByName["Orlen"];
    if (!parnSource || !orlenSource) throw new Error("Could not locate Parn and Orlen in the system compendium.");

    delete parnSource._id;
    delete orlenSource._id;

    const rellixSource = foundry.utils.deepClone(orlenSource);
    rellixSource.name = "Rellix of the Thornglass";
    rellixSource.folder = antagonistFolder.id;
    rellixSource.flags = managedFlag(rellixSource);
    rellixSource.system.details.role = "two-minded huntress";
    rellixSource.system.details.alliance = "Only herself";
    rellixSource.system.biography.value = htmlParagraphs(
      "Rellix of the Thornglass is a female orlen stalking the orchard paths and sinkhole margins for one reason: the parns stole a polished Ancient prism from one of her caches, and she intends to get it back with or without anyone's comfort.",
      "Unlike the mad urgency driving the Glasshive, Rellix is coldly purposeful. She is willing to let Black Spring suffer while she watches the situation ripen, but she is practical enough to accept an arrangement that returns her property without wasting her strength.",
      "Speaking with Rellix always feels like negotiating with two judges sharing one body. One mind is curt and transactional; the other is sharper, more invasive, and far too interested in what fear smells like on people."
    );
    rellixSource.system.biography.appearance = htmlParagraphs(
      "A towering two-headed huntress with bark-dark hide, glassy thorn growths along her shoulders, and long muscled arms built for climbing broken ruins and tearing prey apart when discussion fails.",
      "Her twin faces rarely agree on expression. One studies with reptilian stillness while the other shows teeth in small, contemptuous smiles, and both sets of eyes catch reflected light like polished stones."
    );
    rellixSource.system.biography.notes = htmlParagraphs(
      "Rellix is open to bargaining if the party treats her as a dangerous equal rather than a monster to be placated. She wants the Sunkey Prism, not a prolonged fight, and will trade safe passage, local knowledge, and a promise to leave Black Spring alone if the bargain is efficient.",
      "She becomes more hostile when lied to clumsily, offered substitutes, or made to think the party intends to keep the prism after making terms. If a character demonstrates nerve, perceptiveness, or useful cruelty, one of her minds may begin to respect them."
    ) + htmlList([
      "<strong>Roleplay cues:</strong> one head speaks in crisp, spare Common; the other cuts in with unnervingly personal telepathic observations.",
      "<strong>What she wants:</strong> the Sunkey Prism returned intact and her effort minimized.",
      "<strong>What changes her stance:</strong> proof the party can reach the nest, credible promises about the prism, or evidence the Choir Shard threatens her interests too.",
      "<strong>Danger note:</strong> if talks fail, she fights like an ambush predator and withdraws if the exchange stops favoring her."
    ]);
    applyTokenArt(rellixSource, seed.antagonistArt.rellix);

    const parnActorSource = foundry.utils.deepClone(parnSource);
    parnActorSource.folder = antagonistFolder.id;
    parnActorSource.flags = managedFlag(parnActorSource);
    parnActorSource.system.details.role = "hive raider";
    parnActorSource.system.biography.value = htmlParagraphs(
      "Parns are large scavenging hive-creatures that normally raid by appetite, bright surfaces, and ugly opportunism rather than any real strategy. In Black Spring's region they have begun hitting with unusual coordination, persistence, and timing.",
      "The Glasshive brood has been warped by the Choir Shard's resonance. Instead of dispersing after easy loot, they keep returning to the same targets, dragging off polished salvage, and swarming around reflected light as if trying to feed some shared obsession."
    );
    parnActorSource.system.biography.appearance = htmlParagraphs(
      "A heavy beetle-like horror with plated body segments, hooked forelimbs, grinding mandibles, and barbed spines that vibrate faintly when the Shard's hum is near.",
      "Its shell catches stray light in oily bands of bronze and black, while the softer joints beneath show raw amber flesh and twitching sensory filaments."
    );
    parnActorSource.system.biography.notes = htmlParagraphs(
      "Run parns as aggressive scavenger-raiders rather than disciplined soldiers. They go for exposed civilians, bright salvage, and isolated targets, then fall back if badly bloodied unless the Shard's influence is strongest nearby.",
      "They are unusually reactive to polished metal, reflected light, and the Choir Shard's broadcast. Even dead specimens can provide clues through their humming spines and unnatural fixation."
    ) + htmlList([
      "<strong>Roleplay cues:</strong> constant clicking, abrupt swarm turns, and ugly curiosity toward shiny objects.",
      "<strong>What they want:</strong> easy meat, bright salvage, and whatever instinct the Shard is pushing into a frenzy.",
      "<strong>Encounter hook:</strong> careful players can notice the vibrating spines and trace the raids back to a northeast resonance source.",
      "<strong>Tactical note:</strong> they pressure flanks and stragglers first, then pile onto weakness."
    ]);
    applyTokenArt(parnActorSource, seed.antagonistArt.parn);

    const alphaSource = foundry.utils.deepClone(parnSource);
    alphaSource.name = "Parn Alpha of the Choir";
    alphaSource.folder = antagonistFolder.id;
    alphaSource.flags = managedFlag(alphaSource);
    alphaSource.system.details.role = "shard-maddened brood alpha";
    alphaSource.system.details.level = Math.max(12, Number(alphaSource.system.details.level || 10) + 2);
    alphaSource.system.resources.hp.base = 70;
    alphaSource.system.resources.hp.value = 70;
    alphaSource.system.resources.hp.max = 70;
    alphaSource.system.biography.value = htmlParagraphs(
      "This oversized parn has nested closest to the Choir Shard and absorbed more of its resonance than the rest of the brood. It does not merely raid; it drives the hive's violence forward like a living tuning fork for the Glasshive's madness.",
      "The alpha is more durable, more aggressive, and far less willing to break off a fight than ordinary parns. It behaves less like a scavenger and more like a guardian repeatedly jolted awake by the crystal's pulse."
    );
    alphaSource.system.biography.appearance = htmlParagraphs(
      "A swollen, battle-scarred brood alpha with thicker plating, brighter cracks of bioluminescent resonance in the shell, and spines that sing audibly when it is enraged.",
      "Its mandibles chatter in harsh, metallic pulses and its forelimbs end in heavier hooked claws scarred by stone, steel, and whatever else got between it and the Shard."
    );
    alphaSource.system.biography.notes = htmlParagraphs(
      "Use the alpha as a momentum piece. It presses toward the loudest threat, the brightest object, or anyone close to the Choir Shard, and it can keep lesser parns engaged by sheer furious presence.",
      "If the Shard is shielded, moved, or broken, the alpha should feel the change immediately. That gives observant players a strong read that the crystal is not just treasure but the nerve center of the whole problem."
    ) + htmlList([
      "<strong>Roleplay cues:</strong> metallic clicking loud enough to hurt, violent fixations, and sudden lunges toward the Shard or its handlers.",
      "<strong>What it wants:</strong> remain near the Choir Shard and destroy anything threatening the resonance source.",
      "<strong>Encounter hook:</strong> its behavior can tip players off that moving the Shard changes the battle.",
      "<strong>Tactical note:</strong> let it anchor the fight around the relay core instead of wandering like a normal brute."
    ]);
    applyTokenArt(alphaSource, seed.antagonistArt.parnAlpha ?? seed.antagonistArt.parn);

    const createdAntagonists = await Actor.createDocuments([parnActorSource, alphaSource, rellixSource], { renderSheet: false });
    createdAntagonists.forEach((actor) => actorByName.set(actor.name, actor));

    const journalEntries = await JournalEntry.createDocuments(seed.journals.map((entry) => ({
      name: entry.name,
      folder: entry.group === "handouts" ? handoutJournalFolder.id : gmJournalFolder.id,
      ownership: {
        default: entry.audience === "player"
          ? CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER
          : CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
      },
      flags: managedFlag({ flags: { [moduleId]: { slug: entry.slug, audience: entry.audience, group: entry.group } } }),
      pages: entry.pages
    })), { renderSheet: false });
    const journalBySlug = new Map(journalEntries.map((entry) => [entry.flags?.[moduleId]?.slug, entry]));

    const macro = await Macro.create({
      ...seed.macro,
      folder: macroRoot.id,
      flags: managedFlag()
    }, { renderSheet: false });

    const villageScene = await Scene.create({
      ...seed.scenes.village,
      folder: sceneRoot.id
    }, { renderSheet: false });
    const wildernessScene = await Scene.create({
      ...seed.scenes.wilderness,
      folder: sceneRoot.id
    }, { renderSheet: false });
    const nestScene = await Scene.create({
      ...seed.scenes.nest,
      folder: sceneRoot.id
    }, { renderSheet: false });

    function getJournalTarget(entrySlug, pageName) {
      const entry = journalBySlug.get(entrySlug);
      if (!entry) throw new Error(`Journal entry slug "${entrySlug}" was not created.`);
      const page = pageName
        ? entry.pages.find((candidate) => candidate.name === pageName)
        : entry.pages.contents?.[0] ?? entry.pages[0];
      if (!page) throw new Error(`Journal page "${pageName}" was not found on entry "${entry.name}".`);
      return { entry, page };
    }

    async function linkSceneJournal(scene, linkSpec) {
      const target = getJournalTarget(linkSpec.entrySlug, linkSpec.pageName);
      await scene.update({
        journal: target.entry.id,
        journalEntryPage: target.page.id
      });
    }

    async function createSceneNotes(scene, specs) {
      const noteSources = specs.map((spec, index) => {
        const target = getJournalTarget(spec.entrySlug, spec.pageName);
        return {
          entryId: target.entry.id,
          pageId: target.page.id,
          x: spec.x,
          y: spec.y,
          text: spec.text,
          sort: index,
          iconSize: 46,
          texture: { src: spec.icon ?? "icons/svg/book.svg" },
          flags: managedFlag()
        };
      });
      if (noteSources.length) await scene.createEmbeddedDocuments("Note", noteSources);
    }

    async function createSceneTiles(scene, specs = []) {
      const tileSources = specs.map((spec, index) => ({
        x: spec.x,
        y: spec.y,
        width: spec.width,
        height: spec.height,
        rotation: spec.rotation ?? 0,
        alpha: spec.alpha ?? 1,
        hidden: !!spec.hidden,
        locked: false,
        overhead: false,
        sort: index,
        elevation: spec.elevation ?? 0,
        texture: {
          src: spec.img,
          scaleX: 1,
          scaleY: 1,
          tint: null
        },
        flags: managedFlag()
      }));
      if (tileSources.length) await scene.createEmbeddedDocuments("Tile", tileSources);
    }

    async function createSceneWalls(scene, specs = []) {
      const doorTypes = {
        none: CONST.WALL_DOOR_TYPES.NONE,
        door: CONST.WALL_DOOR_TYPES.DOOR,
        secret: CONST.WALL_DOOR_TYPES.SECRET
      };
      const doorStates = {
        closed: CONST.WALL_DOOR_STATES.CLOSED,
        open: CONST.WALL_DOOR_STATES.OPEN,
        locked: CONST.WALL_DOOR_STATES.LOCKED
      };
      const wallSources = specs.map((spec) => ({
        c: spec.coords,
        move: CONST.WALL_MOVEMENT_TYPES.NORMAL,
        sight: CONST.WALL_SENSE_TYPES.NORMAL,
        light: CONST.WALL_SENSE_TYPES.NORMAL,
        sound: CONST.WALL_SENSE_TYPES.NORMAL,
        door: doorTypes[spec.door ?? "none"] ?? CONST.WALL_DOOR_TYPES.NONE,
        ds: doorStates[spec.ds ?? "closed"] ?? CONST.WALL_DOOR_STATES.CLOSED,
        flags: managedFlag()
      }));
      if (wallSources.length) await scene.createEmbeddedDocuments("Wall", wallSources);
    }

    const villageTokenSpecs = [
      { actor: "Speaker Sela Harrow", x: 1320, y: 960, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY },
      { actor: "Captain Tern Voss", x: 870, y: 940, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY },
      { actor: "Mother Brin", x: 990, y: 1210, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY },
      { actor: "Cobb Irontine", x: 1170, y: 828, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY },
      { actor: "Pell Mender", x: 1940, y: 1190, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY },
      { actor: "Lantern-8", x: 1540, y: 986, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY },
      { actor: "Parn", x: 500, y: 860, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, hidden: true, attackWave: 1 },
      { actor: "Parn", x: 604, y: 1020, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, hidden: true, attackWave: 1 },
      { actor: "Parn", x: 2342, y: 708, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, hidden: true, attackWave: 1 },
      { actor: "Parn", x: 2258, y: 1110, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, hidden: true, attackWave: 1 },
      { actor: "Parn", x: 1546, y: 1186, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, hidden: true, attackWave: 2 },
      { actor: "Parn", x: 1828, y: 1184, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, hidden: true, attackWave: 2 },
      { actor: "Parn Alpha of the Choir", x: 1988, y: 1326, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, hidden: true, attackWave: 2 }
    ];

    const wildernessTokenSpecs = [
      { actor: "Rellix of the Thornglass", x: 1738, y: 980, disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL }
    ];

    const nestTokenSpecs = [
      { actor: "Parn", x: 824, y: 1108, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE },
      { actor: "Parn", x: 1018, y: 1382, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE },
      { actor: "Parn", x: 1494, y: 1170, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE },
      { actor: "Parn", x: 2008, y: 910, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE },
      { actor: "Parn Alpha of the Choir", x: 1436, y: 940, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE }
    ];

    async function createTokens(scene, specs) {
      const tokenSources = [];
      for (const spec of specs) {
        const actor = actorByName.get(spec.actor);
        if (!actor) throw new Error(`No actor named "${spec.actor}" available for scene ${scene.name}.`);
        const token = await actor.getTokenDocument({
          x: spec.x,
          y: spec.y,
          hidden: !!spec.hidden,
          disposition: spec.disposition,
          displayName: spec.hidden ? CONST.TOKEN_DISPLAY_MODES.HOVER : CONST.TOKEN_DISPLAY_MODES.ALWAYS,
          bar1: { attribute: "resources.hp" },
          flags: spec.attackWave ? { [moduleId]: { attackWave: spec.attackWave } } : {}
        });
        tokenSources.push(token.toObject());
      }
      return scene.createEmbeddedDocuments("Token", tokenSources);
    }

    await createTokens(villageScene, villageTokenSpecs);
    await createTokens(wildernessScene, wildernessTokenSpecs);
    await createTokens(nestScene, nestTokenSpecs);
    await linkSceneJournal(villageScene, seed.sceneLinks.village);
    await linkSceneJournal(wildernessScene, seed.sceneLinks.wilderness);
    await linkSceneJournal(nestScene, seed.sceneLinks.nest);
    await createSceneNotes(villageScene, seed.sceneNotes.village);
    await createSceneNotes(wildernessScene, seed.sceneNotes.wilderness);
    await createSceneNotes(nestScene, seed.sceneNotes.nest);
    await createSceneWalls(villageScene, seed.sceneWalls?.village);
    await createSceneWalls(wildernessScene, seed.sceneWalls?.wilderness);
    await createSceneWalls(nestScene, seed.sceneWalls?.nest);
    await createSceneTiles(villageScene, seed.sceneTiles?.village);
    await createSceneTiles(wildernessScene, seed.sceneTiles?.wilderness);
    await createSceneTiles(nestScene, seed.sceneTiles?.nest);

    const adventurePack = await CompendiumCollection.createCompendium({
      name: packName,
      label: packLabel,
      type: "Adventure",
      system: systemId
    });

    const trackedFolders = [actorRoot, pregenFolder, villagerFolder, antagonistFolder, sceneRoot, journalRoot, gmJournalFolder, handoutJournalFolder, macroRoot];
    const trackedActors = Array.from(actorByName.values());
    const trackedScenes = [villageScene, wildernessScene, nestScene];
    const trackedMacros = [macro];
    const trackedJournals = journalEntries;

    function toAdventureData(document, packCollection, { clearOwnership = true } = {}) {
      return document.toCompendium(packCollection, {
        clearSort: false,
        clearFolder: false,
        clearFlags: false,
        clearSource: false,
        clearOwnership,
        clearState: true,
        keepId: true
      });
    }

    const adventureSource = {
      name: moduleTitle,
      img: seed.coverImg,
      caption: "<p>Black Spring is running out of patience, livestock, and wall planks.</p>",
      description: [
        "<p><strong>The Parns of Black Spring</strong> is a Gamma World 1e one-shot for Foundry VTT 13.</p>",
        "<p>It includes named villagers, six pregenerated characters, a staged parn raid, a wilderness bargaining scene with Rellix the orlen, and the Glasshive nest where the Choir Shard has driven the parns into a frenzy.</p>"
      ].join(""),
      actors: trackedActors.map((doc) => toAdventureData(doc, adventurePack.collection)),
      scenes: trackedScenes.map((doc) => toAdventureData(doc, adventurePack.collection)),
      journal: trackedJournals.map((doc) => toAdventureData(doc, adventurePack.collection, { clearOwnership: false })),
      macros: trackedMacros.map((doc) => toAdventureData(doc, adventurePack.collection)),
      folders: trackedFolders.map((doc) => toAdventureData(doc, adventurePack.collection)),
      items: [],
      tables: [],
      playlists: [],
      cards: [],
      combats: [],
      flags: managedFlag()
    };

    const [adventureDocument] = await Adventure.createDocuments([adventureSource], {
      pack: adventurePack.collection,
      keepId: true,
      keepEmbeddedIds: true,
      diff: false,
      recursive: false
    });
    await adventurePack.getIndex();

    return {
      adventurePack: adventurePack.collection,
      adventureId: adventureDocument.id,
      actorCount: trackedActors.length,
      sceneCount: trackedScenes.length,
      journalCount: trackedJournals.length,
      macroCount: trackedMacros.length
    };
  }, {
    moduleId,
    moduleTitle,
    packName,
    packLabel,
    systemId: SYSTEM_ID,
    seed
  });
}

async function ensureModuleActive(page) {
  const changed = await page.evaluate(async ({ moduleId }) => {
    const config = foundry.utils.deepClone(game.settings.get("core", "moduleConfiguration"));
    if (!config[moduleId]) {
      config[moduleId] = true;
      await game.settings.set("core", "moduleConfiguration", config);
      return true;
    }
    return false;
  }, { moduleId });

  if (!changed) return;
  await page.reload({ waitUntil: "networkidle" });
  if (!page.url().includes("/game")) await login(page);
  await page.waitForTimeout(3000);
}

async function verifyImport(page) {
  await ensureModuleActive(page);
  return page.evaluate(async ({ moduleId, packName, moduleTitle }) => {
    const availableModules = [...game.modules.keys()];
    if (!availableModules.includes(moduleId)) {
      throw new Error(`Module ${moduleId} is not present in game.modules.`);
    }

    const packId = `${moduleId}.${packName}`;
    const pack = game.packs.get(packId);
    if (!pack) throw new Error(`Module adventure pack ${packId} is not available after enabling the module.`);
    const docs = await pack.getDocuments();
    const adventure = docs.find((doc) => doc.name === moduleTitle);
    if (!adventure) throw new Error(`Adventure "${moduleTitle}" was not found in ${packId}.`);

    const existingFolders = game.folders.filter((folder) => folder.name === moduleTitle);
    if (existingFolders.length) {
      await Folder.deleteDocuments(existingFolders.map((folder) => folder.id), {
        deleteSubfolders: true,
        deleteContents: true
      });
    }

    const importResult = await adventure.import({ dialog: false });
    const summary = {
      pack: packId,
      created: Object.fromEntries(
        Object.entries(importResult.created).map(([name, docs]) => [name, docs.length])
      ),
      updated: Object.fromEntries(
        Object.entries(importResult.updated).map(([name, docs]) => [name, docs.length])
      )
    };

    const villageScene = game.scenes.find((scene) => scene.name === "Black Spring Village");
    const wildernessScene = game.scenes.find((scene) => scene.name === "Broken Reach Wilds");
    const nestScene = game.scenes.find((scene) => scene.name === "Glasshive Nest");
    if (!villageScene || !wildernessScene || !nestScene) {
      throw new Error("Expected imported scenes were missing after adventure import.");
    }
    if (villageScene.tokens.size < 10) throw new Error("Village scene imported with too few tokens.");
    if (nestScene.tokens.size < 4) throw new Error("Nest scene imported with too few tokens.");
    if (nestScene.tiles.size < 1) throw new Error("Nest scene imported without the Choir Shard tile.");
    if (nestScene.walls.size < 30) throw new Error("Nest scene imported without the configured walls and doors.");
    if (villageScene.notes.size < 3 || wildernessScene.notes.size < 3 || nestScene.notes.size < 2) {
      throw new Error("Scene note handouts did not import as expected.");
    }
    if (!game.actors.find((actor) => actor.name === "Nara Quill")) throw new Error("Pregenerated actors did not import.");
    if (!game.actors.find((actor) => actor.name === "Speaker Sela Harrow")) throw new Error("Villagers did not import.");
    if (!game.macros.find((macro) => macro.name === "Trigger Parn Raid")) throw new Error("The parn raid macro did not import.");
    if (!game.journal.find((entry) => entry.name === "Handout: Captain Voss's Trail Sketch")) {
      throw new Error("Handout journals did not import.");
    }

    const npcNames = [
      "Speaker Sela Harrow",
      "Captain Tern Voss",
      "Mother Brin",
      "Cobb Irontine",
      "Pell Mender",
      "Lantern-8",
      "Rellix of the Thornglass",
      "Parn",
      "Parn Alpha of the Choir"
    ];
    const npcBioAudit = {};
    for (const name of npcNames) {
      const actor = game.actors.find((candidate) => candidate.name === name);
      if (!actor) throw new Error(`Expected NPC actor "${name}" was missing after import.`);
      const role = String(actor.system.details?.role ?? "").trim();
      const biography = String(actor.system.biography?.value ?? "").trim();
      const appearance = String(actor.system.biography?.appearance ?? "").trim();
      const notes = String(actor.system.biography?.notes ?? "").trim();
      if (!role || !biography || !appearance || !notes) {
        throw new Error(`NPC actor "${name}" imported without complete bio fields.`);
      }
      npcBioAudit[name] = {
        role,
        biographyLength: biography.length,
        appearanceLength: appearance.length,
        notesLength: notes.length
      };
    }

    const sampleSheets = {};
    for (const name of ["Speaker Sela Harrow", "Rellix of the Thornglass", "Parn", "Parn Alpha of the Choir"]) {
      const actor = game.actors.find((candidate) => candidate.name === name);
      const enrichedBiography = await TextEditor.enrichHTML(actor.system.biography?.value ?? "");
      const enrichedAppearance = await TextEditor.enrichHTML(actor.system.biography?.appearance ?? "");
      const enrichedNotes = await TextEditor.enrichHTML(actor.system.biography?.notes ?? "");
      if (!String(enrichedBiography ?? "").trim() || !String(enrichedAppearance ?? "").trim() || !String(enrichedNotes ?? "").trim()) {
        throw new Error(`Actor sheet context for "${name}" did not render bio-tab content.`);
      }
      sampleSheets[name] = {
        role: actor.system.details.role,
        biographyRendered: enrichedBiography.length,
        appearanceRendered: enrichedAppearance.length,
        notesRendered: enrichedNotes.length
      };
    }

    return {
      summary,
      villageTokens: villageScene.tokens.size,
      wildernessTokens: wildernessScene.tokens.size,
      nestTokens: nestScene.tokens.size,
      nestWalls: nestScene.walls.size,
      nestTiles: nestScene.tiles.size,
      villageNotes: villageScene.notes.size,
      wildernessNotes: wildernessScene.notes.size,
      nestNotes: nestScene.notes.size,
      npcBioAudit,
      sampleSheets
    };
  }, { moduleId, packName, moduleTitle });
}

generateAllAssets(repoRoot);
installModuleSymlink();

const built = await withGamePage(buildAdventureContent);
copyPackToRepo();
await restartFoundryApp();
const verification = await withGamePage(verifyImport);

console.log("Built adventure pack:");
console.log(`- Pack: ${built.adventurePack}`);
console.log(`- Actors: ${built.actorCount}`);
console.log(`- Scenes: ${built.sceneCount}`);
console.log(`- Journals: ${built.journalCount}`);
console.log(`- Macros: ${built.macroCount}`);
console.log("Verified module import:");
console.log(JSON.stringify(verification, null, 2));
