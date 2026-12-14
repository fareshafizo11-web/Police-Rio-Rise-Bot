const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
  PermissionFlagsBits,
  OverwriteType
} = require("discord.js");
const fs = require("fs");
const path = require("path");

const config = require("../config");
const {
  db,
  statements,
  addAuditLog,
  deactivateAllTransaction
} = require("../database");

const MAX_WARNINGS = config.MAX_WARNINGS || 3;
const QUIZ_DURATION_MS = 25000;

const DEMOTION_RANKS = [
  "ملازم",
  "نقيب",
  "رائد تدخل سريع",
  "رائد FPI",
  "رائد تدريب",
  "نائب"
];

const FEATURES_CONFIG_FILE = path.join(__dirname, "bot_features_config.json");
const QUIZ_STORE_FILE = path.join(__dirname, "quiz_store.json");

const QUIZ_QUESTIONS = [
  {
    q: "ما هو قانون DM (DEATHMATCH)؟",
    answer: "قتل أو إلحاق الضرر بلاعب دون سبب.",
    keywords: ["قتل لاعب دون سبب", "الحاق الضرر بلاعب دون سبب", "قتل بلاعب دون سبب", "الضرر بلاعب دون سبب"]
  },
  {
    q: "ما هو قانون MDM (Mass Deathmatch)؟",
    answer: "قتل أو إلحاق الضرر بثلاثة لاعبين أو أكثر دون وجود سبب أو مبرر داخل الرول بلاي.",
    keywords: ["ثلاثه لاعبين او اكثر", "3 لاعبين او اكثر", "قتل ثلاثه لاعبين", "الحاق الضرر بثلاثه لاعبين"]
  },
  {
    q: "ما هو قانون RDM (Random Deathmatch)؟",
    answer: "إنشاء قتال عشوائي أو الاشتباك وإطلاق النار على اللاعبين دون سبب أو مشاركة مبررة.",
    keywords: ["انشاء قتال عشوائي", "قتال عشوائي", "اطلاق النار علي اللاعبين دون سبب", "اشتباك بدون سبب"]
  },
  {
    q: "ما هو قانون VDM (Vehicle Deathmatch)؟",
    answer: "الدهس أو دهس اللاعبين بالمركبة دون سبب مقبول داخل الرول بلاي.",
    keywords: ["دهس اللاعبين بالمركبه", "دهس بالمركبه", "دهس بالسياره", "دهس دون سبب"]
  },
  {
    q: "ما هو قانون MG (Metagaming / ميتا جيمنج)؟",
    answer: "ميتا جيمنج: استخدام معلومات حصلت عليها من خارج اللعبة، مثل الديسكورد أو البث المباشر، والاستفادة منها داخل اللعبة.",
    keywords: ["ميتا جيمنج", "معلومات من خارج اللعبه", "خارج اللعبه داخل اللعبه", "الاستفاده من معلومات خارج اللعبه"]
  },
  {
    q: "ما هو قانون CL (Combat Log)؟",
    answer: "الخروج من اللعبة أثناء وجودك في أكشن بهدف الهروب من نتيجة الموقف، مثل الخطف أو القتل أو الاعتقال.",
    keywords: ["الخروج من اللعبه اثناء اكشن", "الخروج من اللعبه للهروب", "الهروب من نتيجه الموقف", "الخروج اثناء الخطف او الاعتقال"]
  },
  {
    q: "ما هو قانون RK (Revenge Kill)؟",
    answer: "قتل أو إيذاء لاعب بهدف الانتقام منه بسبب قتلك سابقًا.",
    keywords: ["الانتقام بسبب قتلك", "قتل لاعب للانتقام", "ايذاء لاعب للانتقام", "الانتقام من لاعب قتلك"]
  },
  {
    q: "ما هو قانون SK (Spawn Kill)؟",
    answer: "قتل لاعب أو إلحاق الضرر به في منطقة ظهور اللاعبين التابعة لأي فصيل أو منظمة.",
    keywords: ["منطقه ظهور اللاعبين", "منطقه السباون", "قتل في منطقه الظهور", "سباون كيل"]
  },
  {
    q: "ما هو قانون TK (Team Kill)؟",
    answer: "قتل حليف أو إلحاق الضرر بأحد أعضاء فصيلك أو فصيل حليف دون مبرر.",
    keywords: ["قتل حليف", "الضرر باحد اعضاء فصيلك", "قتل عضو من الفصيل", "قتل فصيل حليف"]
  },
  {
    q: "ما هو قانون SAAV (No Love of Life)؟",
    answer: "عدم الاهتمام بحياة شخصيتك داخل اللعبة، والتصرف دون خوف من الموت رغم وجود خطر حقيقي يهدد حياتك.",
    keywords: ["عدم الاهتمام بحياه شخصيتك", "تصرف دون خوف من الموت", "عدم الخوف علي الحياه", "خطر حقيقي يهدد حياتك", "عدم الحفاظ علي حياه شخصيتك"]
  },
  {
    q: "ما هو قانون PG (Power Gaming)؟",
    answer: "القيام بأفعال غير واقعية أو مستحيلة في الحياة الحقيقية، مثل صعود جبل شديد الانحدار بسيارة غير مخصصة لذلك.",
    keywords: ["افعال غير واقعيه", "افعال مستحيله في الواقع", "صعود جبل بسياره", "باور جيمنج"]
  },
  {
    q: "ما هو قانون RPFW (Roleplay For Win)؟",
    answer: "استغلال الرول بلاي لفرض الفوز لنفسك دائمًا، والتصرف وكأن شخصيتك لا يمكن أن تخسر أو تُهزم.",
    keywords: ["فرض الفوز لنفسك", "استغلال الرول بلاي للفوز", "لا يمكن ان تخسر", "عدم قبول الهزيمه"]
  },
  {
    q: "ما هو قانون MIX (Mixing)؟",
    answer: "خلط الأمور والمعلومات الخارجة عن الرول بلاي بالأمور التي تحدث داخله.",
    keywords: ["خلط المعلومات الخارجه عن الرول بلاي", "خلط الخارج بالداخل", "ميكسينج", "خلط الامور الخارجه عن الرول بلاي"]
  },
  {
    q: "ما هو قانون VPA (Voltar Para Ação)؟",
    answer: "العودة إلى نفس الأكشن بعد الموت أو مغادرة الموقف، قبل انتهاء المدة المحددة في القوانين.",
    keywords: ["العوده الي نفس الاكشن", "العوده بعد الموت للاكشن", "العوده قبل انتهاء المده", "رجوع لنفس الاكشن"]
  },
  {
    q: "ما هو قانون ASF (Action in Safe Zone)؟",
    answer: "قتل في المنطقة الآمنة أو بدء وتنفيذ أكشن داخل منطقة آمنة.",
    keywords: ["قتل في المنطقه الامنه", "اكشن داخل منطقه امنه", "تنفيذ اكشن في سيف زون", "قتل داخل سيف زون"]
  },
  {
    q: "ما هو قانون FAIL (Failed Action)؟",
    answer: "تصرف خاطئ أو تنفيذ أكشن بطريقة مخالفة للقوانين وشروط اللعب.",
    keywords: ["تصرف خاطئ", "تنفيذ اكشن مخالف للقوانين", "اكشن فاشل", "مخالفه شروط اللعب"]
  },
  {
    q: "ما هو قانون DMA (Death Match Auto)؟",
    answer: "تدمير المركبات أو إلحاق الضرر بالمركبات دون سبب أو مبرر داخل الرول بلاي.",
    keywords: ["تدمير المركبات دون سبب", "الحاق الضرر بالمركبات", "تدمير السيارات بدون سبب", "تدمير مركبه"]
  },
  {
    q: "ما هو قانون NRA / RNA (Non-RP Area)؟",
    answer: "حمل السلاح في الأماكن العامة أو استخدامه في المناطق الممنوعة مثل المستشفى والشرطة وأماكن العمل.",
    keywords: ["حمل السلاح في الاماكن العامه", "استخدام السلاح في المناطق الممنوعه", "سلاح في المستشفي او الشرطه", "منطقه ممنوع فيها السلاح"]
  },
  {
    q: "ما هو قانون KOS (Kill On Sight)؟",
    answer: "قتل لاعب بمجرد رؤيته دون وجود سبب أو سياق رول بلاي يبرر قتله.",
    keywords: ["قتل لاعب بمجرد رؤيته", "القتل بمجرد الرؤيه", "قتل دون سياق رول بلاي", "كيل اون سايت"]
  },
  {
    q: "ما هو قانون AI؟",
    answer: "اقتحام أو التواجد حول ممتلكات خاصة باللاعبين بهدف فرض أكشن عليهم أو التدخل في الرول بلاي الخاص بهم.",
    keywords: ["اقتحام ممتلكات خاصه", "التواجد حول ممتلكات اللاعبين", "فرض اكشن علي ممتلكات خاصه"]
  },
  {
    q: "ما هو قانون INA (Invasion Not Authorized)؟",
    answer: "اقتحام غير مصرح به لأماكن الفصائل أو المنظمات دون إذن أو تصريح من الإدارة.",
    keywords: ["اقتحام غير مصرح به", "اقتحام اماكن الفصائل بدون اذن", "اقتحام منظمه بدون تصريح"]
  },
  {
    q: "ما هو قانون TSC (Transfer Without Consent)؟",
    answer: "نقل أغراض أو عناصر إلى إداري دون الحصول على موافقته.",
    keywords: ["نقل اغراض لاداري بدون موافقه", "نقل عناصر لاداري بدون اذن", "نقل اغراض دون موافقه الاداري"]
  },
  {
    q: "ما هو قانون ECI؟",
    answer: "تعليم اللاعبين أوامر غير صحيحة بهدف تضليلهم أو تحقيق مصلحة شخصية.",
    keywords: ["تعليم اوامر غير صحيحه", "تضليل اللاعبين باوامر خاطئه", "اوامر غير صحيحه لتضليلهم"]
  },
  {
    q: "ما هو قانون CC؟",
    answer: "قطع الطرق أو قطع الطريق على اللاعبين دون سبب أو مبرر نظامي.",
    keywords: ["قطع الطرق بدون سبب", "قطع الطريق علي اللاعبين", "قطع الطريق بدون مبرر"]
  },
  {
    q: "ما هو قانون ABUSE؟",
    answer: "سوء استخدام السلطة أو الصلاحيات أو المنصب داخل اللعبة أو الفصيل.",
    keywords: ["سوء استخدام السلطه", "سوء استخدام الصلاحيات", "سوء استخدام المنصب"]
  },
  {
    q: "ما هو قانون USE؟",
    answer: "سوء استخدام مركبات العمل أو استغلالها في غير الغرض المخصص لها.",
    keywords: ["سوء استخدام مركبات العمل", "استغلال مركبات العمل", "مركبات العمل في غير الغرض"]
  },
  {
    q: "ما هو قانون FORCE RP؟",
    answer: "فرض حدث أو سيناريو على لاعب آخر دون إعطائه فرصة أو مساحة طبيعية للتفاعل داخل الرول بلاي.",
    keywords: ["فرض حدث او سيناريو", "فرض حدث علي لاعب", "فرض سيناريو علي لاعب", "فرض سيناريو"]
  },
  {
    q: "ما هو قانون FLAMING RP؟",
    answer: "الشتايم والسب والإهانات أو الاستفزاز اللفظي داخل الرول بلاي أو تجاه اللاعبين.",
    keywords: ["الشتايم والسب والاهانات", "الشتايم والسب", "السب والاهانات", "استفزاز لفظي"]
  },
  {
    q: "ما هو قانون AAP؟",
    answer: "تخريب الأحداث أو تعطيل الأحداث والسيناريوهات الجارية داخل السيرفر.",
    keywords: ["تخريب الاحداث", "تعطيل الاحداث", "تخريب او تعطيل الاحداث", "تعطيل السيناريوهات"]
  },
  {
    q: "ما هو قانون ZZ؟",
    answer: "الجري متعرجاً لتفادي الرصاص بشكل غير واقعي أثناء تبادل إطلاق النار.",
    keywords: ["الجري متعرجا لتفادي الرصاص", "الجري متعرجا", "تفادي الرصاص بالجري المتعرج", "لتفادي الرصاص"]
  },
  {
    q: "ما هو قانون COP BAITING؟",
    answer: "استفزاز موظفين الحكومة أو رجال الأمن عمداً لجذب انتباههم أو افتعال مطاردة أو اشتباك دون سبب رول بلاي حقيقي.",
    keywords: ["استفزاز موظفين الحكومه", "استفزاز رجال الامن", "افتعال مطارده مع الشرطه", "استفزاز الحكومه"]
  },
  {
    q: "ما هو قانون DARK RP؟",
    answer: "الأفعال السامة أو التحرش أو السلوكيات المسيئة والمؤذية للاعبين داخل الرول بلاي.",
    keywords: ["الافعال السامه", "التحرش باللاعبين", "سلوكيات مسيئه ومؤذيه", "افعال سامه او تحرش"]
  }
];

function loadJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8").trim();
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJsonSafe(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch {}
}

let featuresConfig = loadJsonSafe(FEATURES_CONFIG_FILE, {});
let quizStore = loadJsonSafe(QUIZ_STORE_FILE, {});
const activeQuizByChannel = new Map();

function getGuildFeatureConfig(guildId) {
  const existing = featuresConfig[guildId] || {};
  return {
    punishmentChannelId: existing.punishmentChannelId || null,
    inquiryChannelId: existing.inquiryChannelId || null,
    leadershipRoleIds: Array.isArray(existing.leadershipRoleIds)
      ? existing.leadershipRoleIds
      : Array.isArray(config.LEADERSHIP_ROLE_IDS)
        ? [...config.LEADERSHIP_ROLE_IDS]
        : [],
    quizChannelId: existing.quizChannelId || null,
    quizEnabled: existing.quizEnabled !== undefined ? Boolean(existing.quizEnabled) : true,
    lawChannelId: existing.lawChannelId || null,
    lawEnabled: existing.lawEnabled !== undefined ? Boolean(existing.lawEnabled) : true
  };
}

function updateGuildFeatureConfig(guildId, patch) {
  const current = getGuildFeatureConfig(guildId);
  featuresConfig[guildId] = { ...current, ...patch };
  saveJsonSafe(FEATURES_CONFIG_FILE, featuresConfig);
  return featuresConfig[guildId];
}

function getGuildQuizData(guildId) {
  if (!quizStore[guildId]) {
    quizStore[guildId] = { points: {}, banned: {} };
    saveJsonSafe(QUIZ_STORE_FILE, quizStore);
  }
  return quizStore[guildId];
}

function formatPointsValue(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return "0";
  return Number.isInteger(num) ? String(num) : num.toFixed(1).replace(/\.0$/, "");
}

function normalizeArabicText(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[أإآا]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\u0600-\u06FFa-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRuleItem(item) {
  const rawQuestion = item.q || "";
  const codeMatch = rawQuestion.match(/\(([^)]+)\)/);
  const code = codeMatch ? codeMatch[1].trim() : "";
  const title = rawQuestion
    .replace(/^ما هو قانون\s*/i, "")
    .replace(/[؟?]+$/g, "")
    .trim();

  const aliases = new Set();
  const codeTokens = new Set();

  if (title) aliases.add(normalizeArabicText(title));
  if (code) {
    const normCode = normalizeArabicText(code);
    aliases.add(normCode);
    code.split("/").forEach(part => {
      const cleanPart = normalizeArabicText(part);
      if (cleanPart) {
        aliases.add(cleanPart);
        codeTokens.add(cleanPart);
      }
    });
  }

  const withoutParen = normalizeArabicText(
    rawQuestion
      .replace(/\([^)]*\)/g, " ")
      .replace(/^ما هو قانون\s*/i, "")
      .replace(/[؟?]+$/g, "")
  );
  if (withoutParen) aliases.add(withoutParen);

  return {
    title,
    code,
    answer: item.answer,
    keywords: item.keywords || [],
    aliases: [...aliases].filter(Boolean),
    codeTokens: [...codeTokens].filter(Boolean)
  };
}

const PARSED_RULES = QUIZ_QUESTIONS.map(parseRuleItem);

function findMatchingRule(queryText) {
  const cleanQuery = normalizeArabicText(queryText);
  if (!cleanQuery || cleanQuery.length > 80) return null;

  const queryTokens = cleanQuery.split(" ").filter(Boolean);

  for (const rule of PARSED_RULES) {
    if (rule.aliases.includes(cleanQuery)) {
      return rule;
    }
  }

  for (const rule of PARSED_RULES) {
    for (const alias of rule.aliases) {
      if (alias.length >= 2 && cleanQuery === alias) {
        return rule;
      }
      if (queryTokens.length <= 4 && alias.split(" ").some(w => w.length >= 2 && w === cleanQuery)) {
        return rule;
      }
    }
  }

  if (queryTokens.length <= 5) {
    for (const rule of PARSED_RULES) {
      for (const alias of rule.aliases) {
        if (alias.length >= 3 && cleanQuery.includes(alias)) {
          return rule;
        }
      }
    }
  }

  return null;
}

function evaluateReverseQuizScore(rule, userAnswer) {
  const normAnswer = normalizeArabicText(userAnswer);
  if (!normAnswer) return 0;

  const answerWords = normAnswer.split(" ").filter(Boolean);

  for (const token of rule.codeTokens || []) {
    if (normAnswer === token || answerWords.includes(token)) {
      return 1;
    }
  }

  const normTitle = normalizeArabicText(rule.title);
  if (normTitle && (normAnswer === normTitle || normAnswer.includes(normTitle))) {
    return 1;
  }

  for (const alias of rule.aliases || []) {
    if (alias.length >= 3 && (normAnswer === alias || normAnswer.includes(alias))) {
      return 0.5;
    }
  }

  return 0;
}

function evaluateForwardQuizScore(rule, userAnswer) {
  const normAnswer = normalizeArabicText(userAnswer);
  if (!normAnswer) return 0;

  for (const kw of rule.keywords || []) {
    const normKw = normalizeArabicText(kw);
    if (normKw && normAnswer.includes(normKw)) {
      return 1;
    }
  }

  const answerWords = normalizeArabicText(rule.answer)
    .split(" ")
    .filter(w => w.length >= 4);

  if (!answerWords.length) return 0;
  const matchedWords = answerWords.filter(w => normAnswer.includes(w));
  const ratio = matchedWords.length / answerWords.length;

  if (ratio >= 0.5 || matchedWords.length >= 3) {
    return 1;
  }
  if (ratio >= 0.25 || matchedWords.length >= 2) {
    return 0.5;
  }
  return 0;
}

function evaluateQuizAnswer(quizItem, userAnswer) {
  if (quizItem.mode === "reverse") {
    return evaluateReverseQuizScore(quizItem.rule, userAnswer);
  }
  return evaluateForwardQuizScore(quizItem.rule, userAnswer);
}

function scheduleInquiryMessageDelete(message, inquiryChannelId) {
  if (!message || !inquiryChannelId || message.channel?.id !== inquiryChannelId) return;

  setTimeout(() => {
    message.delete().catch(() => {});
  }, 10000);
}

function ensurePunishmentChannel(message, cfg, commandLabel) {
  if (!cfg.punishmentChannelId) {
    message.reply(
      "⚠️ لم يتم تحديد روم العقوبات بعد. يرجى استخدام أمر `اعداد التوبيخات` أولًا."
    );
    return false;
  }

  if (message.channel.id !== cfg.punishmentChannelId) {
    message.reply(
      `🚫 مينفعش تستخدم أمر \`${commandLabel}\` هنا، روح شات عقوبات الشرطة <#${cfg.punishmentChannelId}> 🫡`
    );
    return false;
  }

  return true;
}

function hasLeadershipPermission(member, guildId) {
  if (!member) return false;

  const hasAdmin = member.permissions.has(PermissionFlagsBits.Administrator);
  const cfg = getGuildFeatureConfig(guildId);
  const hasRole = Array.isArray(cfg.leadershipRoleIds)
    ? cfg.leadershipRoleIds.some(id => member.roles.cache.has(id))
    : false;

  return hasAdmin || hasRole;
}

function hasAdminPermission(member) {
  if (!member) return false;
  return member.permissions.has(PermissionFlagsBits.Administrator);
}

function extractMentionId(text) {
  const match = text.trim().match(/^<@!?(\d+)>/);
  return match ? match[1] : null;
}

function stripLeadingMention(text) {
  return text.trim().replace(/^<@!?(\d+)>\s*/, "").trim();
}

function parsePunishInput(message, args) {
  const trimmed = args.trim();
  const mentionedMember = message.mentions.members.first();
  const mentionId = mentionedMember?.id || extractMentionId(trimmed);

  if (mentionId) {
    const rest = stripLeadingMention(trimmed).replace(/^-+\s*/, "").trim();
    return {
      mentionId,
      member: mentionedMember || null,
      targetName: null,
      reason: rest
    };
  }

  const dashSplit = trimmed.match(/^(\S+)\s+-\s+([\s\S]+)$/);
  if (dashSplit) {
    return {
      mentionId: null,
      member: null,
      targetName: dashSplit[1].trim(),
      reason: dashSplit[2].trim()
    };
  }

  const firstSpace = trimmed.search(/\s/);
  if (firstSpace === -1) {
    return {
      mentionId: null,
      member: null,
      targetName: trimmed,
      reason: ""
    };
  }

  return {
    mentionId: null,
    member: null,
    targetName: trimmed.slice(0, firstSpace).trim(),
    reason: trimmed.slice(firstSpace).replace(/^-+\s*/, "").trim()
  };
}

function normalizeNameForMatch(str) {
  return (str || "")
    .toLocaleLowerCase()
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function resolveGuildMember(guild, { mentionId, targetName }) {
  if (mentionId) {
    return guild.members.fetch(mentionId).catch(() => null);
  }

  if (!targetName) return null;

  await guild.members.fetch().catch(() => null);
  const rawNeedle = targetName.trim().toLocaleLowerCase();
  const normNeedle = normalizeNameForMatch(targetName);

  const matches = guild.members.cache.filter(member => {
    const names = [
      member.user?.username,
      member.user?.globalName,
      member.displayName
    ].filter(Boolean);

    return names.some(name => {
      const low = name.toLocaleLowerCase();
      return low === rawNeedle || normalizeNameForMatch(name) === normNeedle;
    });
  });

  if (matches.size === 1) return matches.first();
  if (matches.size > 1) return { multiple: [...matches.values()] };

  return null;
}

async function resolveTargetForAction(message, args) {
  const parsed = parsePunishInput(message, args);
  let member = parsed.member;

  if (!member && (parsed.mentionId || parsed.targetName)) {
    const resolved = await resolveGuildMember(message.guild, {
      mentionId: parsed.mentionId,
      targetName: parsed.targetName
    });

    if (resolved?.multiple) {
      return { error: "⚠️ يوجد أكثر من عضو بهذا الاسم. استخدم المنشن الحقيقي." };
    }

    member = resolved || null;
  }

  const fallbackName = parsed.targetName || null;
  if (!member && !fallbackName) {
    return { error: "⚠️ حدد العضو بالمنشن أو الاسم (مثال: `توبيخ Fares_Negm` أو `توبيخ @العضو`)." };
  }

  return {
    member,
    fallbackName,
    reason: (parsed.reason || "").trim()
  };
}

function getTargetKeyAndLabel(member, fallbackName) {
  if (member) {
    return {
      userId: member.id,
      dbUserId: member.id,
      username: member.user.username,
      displayLabel: `${member}`,
      plainName: member.displayName || member.user.username
    };
  }

  const safeName = (fallbackName || "غير معروف").trim();
  return {
    userId: null,
    dbUserId: `name:${safeName}`,
    username: safeName,
    displayLabel: `**${safeName}**`,
    plainName: safeName
  };
}

function getModeratorLabel(message) {
  return `<@${message.author.id}>`;
}

function safeRunStatement(fn, fallback = null) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

function getWarningCountForTarget(guildId, member, fallbackName) {
  const info = getTargetKeyAndLabel(member, fallbackName);
  if (member) {
    const row = safeRunStatement(() => statements.countWarnings.get(guildId, member.id));
    if (row && typeof row.total === "number") return row.total;
  }

  if (fallbackName && statements.countWarningsByUsername) {
    const row = safeRunStatement(() => statements.countWarningsByUsername.get(guildId, fallbackName));
    if (row && typeof row.total === "number") return row.total;
  }

  const rowByDbId = safeRunStatement(() => statements.countWarnings.get(guildId, info.dbUserId));
  return rowByDbId?.total ?? 0;
}

function getActiveWarningsForTarget(guildId, member, fallbackName) {
  const info = getTargetKeyAndLabel(member, fallbackName);
  const collected = new Map();

  if (member) {
    const rows = safeRunStatement(() => statements.activeWarnings.all(guildId, member.id));
    if (Array.isArray(rows)) {
      for (const r of rows) collected.set(r.id, r);
    }
  }

  if (fallbackName && statements.activeWarningsByUsername) {
    const rows = safeRunStatement(() => statements.activeWarningsByUsername.all(guildId, fallbackName));
    if (Array.isArray(rows)) {
      for (const r of rows) collected.set(r.id, r);
    }
  }

  const rowsByDbId = safeRunStatement(() => statements.activeWarnings.all(guildId, info.dbUserId));
  if (Array.isArray(rowsByDbId)) {
    for (const r of rowsByDbId) collected.set(r.id, r);
  }

  return [...collected.values()];
}

function clearTargetActiveWarnings(guildId, member, fallbackName, moderator, reasonText) {
  const activeRows = getActiveWarningsForTarget(guildId, member, fallbackName);
  if (!activeRows.length) return 0;

  safeRunStatement(() => {
    const tx = db.transaction(() => {
      for (const row of activeRows) {
        statements.deactivateOne.run(row.id);
        logWarning(guildId, "WARNING_DELETED", row, moderator, reasonText);
      }
    });
    tx();
  });

  return activeRows.length;
}

function evidenceFrom(message) {
  const file = message.attachments.find(item => {
    const type = item.contentType || "";
    return type.startsWith("image/") || type.startsWith("video/");
  });

  return file
    ? { url: file.url, type: file.contentType || "unknown" }
    : { url: null, type: null };
}

async function dm(member, text) {
  if (!member) return false;
  try {
    await member.send(text);
    return true;
  } catch {
    return false;
  }
}

function logWarning(guildId, action, warning, moderator, details = null) {
  safeRunStatement(() => {
    addAuditLog({
      guild_id: guildId,
      action,
      warning_id: warning?.id ?? null,
      user_id: warning?.user_id ?? null,
      username: warning?.username ?? null,
      moderator_id: moderator.id,
      moderator_name: moderator.username,
      reason: warning?.reason ?? null,
      evidence_url: warning?.evidence_url ?? null,
      details
    });
  });
}

function formatRolesSummary(roles) {
  if (!roles || !roles.length) return "الأدمن فقط (لم يتم تحديد رتب إضافية)";
  return roles.map(id => `<@&${id}>`).join("، ");
}

function buildWarningsSetupEmbedAndComponents(guildId) {
  const cfg = getGuildFeatureConfig(guildId);
  const embed = new EmbedBuilder()
    .setColor(0x2B5B84)
    .setTitle("⚙️ إعدادات التوبيخات والعقوبات")
    .setDescription(
      "اختر الرومات ورتب القيادة من القوائم بالأسفل مباشرة:\n" +
      "• **روم العقوبات:** خاص بأوامر (`توبيخ`، `خفض رتبة`، `طرد`، `توبيخات`، `تصفير توبيخات`).\n" +
      "• **روم استفسر عن عقوبتك:** خاص بأمر (`توبيخاتي` / `عقوباتي`) فقط.\n\n" +
      `• **روم العقوبات:** ${cfg.punishmentChannelId ? `<#${cfg.punishmentChannelId}>` : "⚠️ غير محدد (يجب التحديد)"}\n` +
      `• **روم استفسر عن عقوبتك:** ${cfg.inquiryChannelId ? `<#${cfg.inquiryChannelId}>` : "⚠️ غير محدد (يجب التحديد)"}\n` +
      `• **رتب القيادة:** ${formatRolesSummary(cfg.leadershipRoleIds)}`
    );

  const punishmentRow = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId("cfg_punishment_channel")
      .setPlaceholder("اختر روم العقوبات...")
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
  );

  const inquiryRow = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId("cfg_inquiry_channel")
      .setPlaceholder("اختر روم استفسر عن عقوبتك...")
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
  );

  const rolesRow = new ActionRowBuilder().addComponents(
    new RoleSelectMenuBuilder()
      .setCustomId("cfg_leadership_roles")
      .setPlaceholder("اختر رتبة أو أكثر للقيادة...")
      .setMinValues(0)
      .setMaxValues(10)
  );

  const clearRolesRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("cfg_clear_leadership_roles")
      .setLabel("تفريغ رتب القيادة (أدمن فقط)")
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [embed],
    components: [punishmentRow, inquiryRow, rolesRow, clearRolesRow]
  };
}

function buildQuizSetupEmbedAndComponents(guildId) {
  const cfg = getGuildFeatureConfig(guildId);
  const embed = new EmbedBuilder()
    .setColor(0x2ECC71)
    .setTitle("🧠 إعدادات الاختبارات")
    .setDescription(
      "يجب تحديد روم الاختبارات أولًا قبل استخدام أوامر الاختبارات:\n\n" +
      `• **روم الاختبارات:** ${cfg.quizChannelId ? `<#${cfg.quizChannelId}>` : "⚠️ غير محدد (يجب التحديد)"}\n` +
      `• **حالة النظام:** ${cfg.quizEnabled ? "🟢 مفعّل" : "🔴 متوقف"}`
    );

  const channelRow = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId("cfg_quiz_channel")
      .setPlaceholder("اختر الروم المخصصة للاختبارات...")
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
  );

  const toggleRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("cfg_quiz_toggle")
      .setLabel(cfg.quizEnabled ? "إيقاف الاختبارات" : "تشغيل الاختبارات")
      .setStyle(cfg.quizEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("cfg_quiz_clear_channel")
      .setLabel("إلغاء تحديد الروم")
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [embed],
    components: [channelRow, toggleRow]
  };
}

function buildLawSetupEmbedAndComponents(guildId) {
  const cfg = getGuildFeatureConfig(guildId);
  const embed = new EmbedBuilder()
    .setColor(0xF39C12)
    .setTitle("📜 إعدادات اسأل عن القانون")
    .setDescription(
      "حدد الروم التي يكتب فيها الأعضاء اسم أو رمز القانون ليرد البوت بشرحه تلقائيًا:\n\n" +
      `• **روم اسأل عن القانون:** ${cfg.lawChannelId ? `<#${cfg.lawChannelId}>` : "⚠️ غير محدد (يجب التحديد)"}\n` +
      `• **حالة النظام:** ${cfg.lawEnabled ? "🟢 مفعّل" : "🔴 متوقف"}`
    );

  const channelRow = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId("cfg_law_channel")
      .setPlaceholder("اختر روم اسأل عن القانون...")
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
  );

  const toggleRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("cfg_law_toggle")
      .setLabel(cfg.lawEnabled ? "إيقاف اسأل عن القانون" : "تشغيل اسأل عن القانون")
      .setStyle(cfg.lawEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("cfg_law_clear_channel")
      .setLabel("إلغاء تحديد الروم")
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [embed],
    components: [channelRow, toggleRow]
  };
}

async function openInteractiveSetup(message, mode) {
  if (!hasAdminPermission(message.member)) {
    return message.reply(
      "🚫 هذا الأمر متاح لأصحاب صلاحية الأدمنستراتور (Administrator) فقط."
    );
  }

  let payload;
  if (mode === "warnings") {
    payload = buildWarningsSetupEmbedAndComponents(message.guild.id);
  } else if (mode === "quiz") {
    payload = buildQuizSetupEmbedAndComponents(message.guild.id);
  } else {
    payload = buildLawSetupEmbedAndComponents(message.guild.id);
  }

  const sent = await message.reply(payload);

  const collector = sent.createMessageComponentCollector({
    time: 180000
  });

  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: "⚠️ هذه القائمة خاصة بالمسؤول الذي فتح الإعدادات فقط.",
        ephemeral: true
      });
    }

    if (interaction.isChannelSelectMenu()) {
      const selectedChannelId = interaction.values[0];
      if (interaction.customId === "cfg_punishment_channel") {
        updateGuildFeatureConfig(message.guild.id, { punishmentChannelId: selectedChannelId });
      } else if (interaction.customId === "cfg_inquiry_channel") {
        updateGuildFeatureConfig(message.guild.id, { inquiryChannelId: selectedChannelId });
      } else if (interaction.customId === "cfg_quiz_channel") {
        updateGuildFeatureConfig(message.guild.id, { quizChannelId: selectedChannelId });
      } else if (interaction.customId === "cfg_law_channel") {
        updateGuildFeatureConfig(message.guild.id, { lawChannelId: selectedChannelId });
      }
    } else if (interaction.isRoleSelectMenu()) {
      if (interaction.customId === "cfg_leadership_roles") {
        updateGuildFeatureConfig(message.guild.id, { leadershipRoleIds: interaction.values || [] });
      }
    } else if (interaction.isButton()) {
      const current = getGuildFeatureConfig(message.guild.id);
      if (interaction.customId === "cfg_clear_leadership_roles") {
        updateGuildFeatureConfig(message.guild.id, { leadershipRoleIds: [] });
      } else if (interaction.customId === "cfg_quiz_toggle") {
        updateGuildFeatureConfig(message.guild.id, { quizEnabled: !current.quizEnabled });
      } else if (interaction.customId === "cfg_quiz_clear_channel") {
        updateGuildFeatureConfig(message.guild.id, { quizChannelId: null });
      } else if (interaction.customId === "cfg_law_toggle") {
        updateGuildFeatureConfig(message.guild.id, { lawEnabled: !current.lawEnabled });
      } else if (interaction.customId === "cfg_law_clear_channel") {
        updateGuildFeatureConfig(message.guild.id, { lawChannelId: null });
      }
    }

    let updatedPayload;
    if (mode === "warnings") {
      updatedPayload = buildWarningsSetupEmbedAndComponents(message.guild.id);
    } else if (mode === "quiz") {
      updatedPayload = buildQuizSetupEmbedAndComponents(message.guild.id);
    } else {
      updatedPayload = buildLawSetupEmbedAndComponents(message.guild.id);
    }

    await interaction.update(updatedPayload);
  });

  collector.on("end", () => {
    sent.edit({ components: [] }).catch(() => {});
  });
}

async function showBotCommands(message) {
  const cfg = getGuildFeatureConfig(message.guild.id);
  const inquiryChannelText = cfg.inquiryChannelId ? `<#${cfg.inquiryChannelId}>` : "غير محدد (اعمل اعداد التوبيخات أولًا)";
  const punishmentChannelText = cfg.punishmentChannelId ? `<#${cfg.punishmentChannelId}>` : "غير محدد (اعمل اعداد التوبيخات أولًا)";
  const quizChannelText = cfg.quizChannelId ? `<#${cfg.quizChannelId}>` : "غير محدد (اعمل اعداد الاختبارات أولًا)";
  const lawChannelText = cfg.lawChannelId ? `<#${cfg.lawChannelId}>` : "غير محدد (اعمل اعداد اسأل عن القانون أولًا)";

  const embed = new EmbedBuilder()
    .setColor(0x2B5B84)
    .setTitle("🫡 قائمة أوامر البوت")
    .setDescription(
      "👮‍♂️ **أوامر الأعضاء:**\n" +
      `• \`عقوباتي\` أو \`توبيخاتي\` — عرض توبيخاتك النشطة في ${inquiryChannelText} ⏳\n` +
      `• \`اختبرني\` — بدء سؤال اختبار جديد (25 ثانية، رمز أو شرح، نقطة كاملة أو نصف نقطة) في ${quizChannelText} 🧠\n` +
      `• \`نقاطي\` — عرض نقاطك في الاختبارات داخل ${quizChannelText} ⭐\n` +
      `• \`ترتيب\` — عرض ترتيب أعلى الأعضاء في الاختبارات داخل ${quizChannelText} 🏆\n` +
      `• كتابة اسم أو رمز القانون داخل ${lawChannelText} — عرض شرح القانون ووظيفته 📜\n\n` +
      "🚨 **أوامر القيادة (في روم العقوبات فقط):**\n" +
      `• \`توبيخ @العضو [السبب]\` أو \`توبيخ الاسم_بالاندرسكور [السبب]\` — إصدار توبيخ في ${punishmentChannelText} (الحد الأقصى ${MAX_WARNINGS}/${MAX_WARNINGS} مع تصفير تلقائي وتنبيه القيادة) 🫡\n` +
      `• \`خفض رتبة @العضو [السبب]\` أو \`خفض رتبة الاسم_بالاندرسكور [السبب]\` — اختيار الرتبة الحالية ثم المراد الخفض إليها في ${punishmentChannelText} ⬇️\n` +
      `• \`طرد @العضو [السبب]\` أو \`طرد الاسم_بالاندرسكور [السبب]\` — بلاغ طرد ومسح توبيخاته تلقائيًا في ${punishmentChannelText} 👢\n` +
      `• \`توبيخات @العضو\` أو \`توبيخات الاسم_بالاندرسكور\` أو \`توبيخات\` — عرض التوبيخات في ${punishmentChannelText} 📋\n` +
      `• \`مسح توبيخ @العضو\` / \`مسح توبيخات @العضو\` / \`تصفير توبيخات\` — إدارة التوبيخات في ${punishmentChannelText} 🗑️\n\n` +
      "🛡️ **أوامر الأدمنستراتور فقط:**\n" +
      "• `اعداد التوبيخات` — فتح قائمة اختيار روم العقوبات وروم الاستفسار ورتب القيادة ⚙️\n" +
      "• `اعداد الاختبارات` — فتح قائمة اختيار روم الاختبارات وتشغيل/إيقاف النظام 🛠️\n" +
      "• `اعداد اسأل عن القانون` — فتح قائمة اختيار روم الرد التلقائي على القوانين وتشغيل/إيقاف النظام 📖\n" +
      "• `إضافة نقاط @عضو العدد` / `مسح نقاط @عضو العدد` — تعديل نقاط عضو في الاختبارات ➕➖\n" +
      "• `تصفير الاختبارات` — تصفير نقاط الاختبارات فقط (دون المساس بالتوبيخات) 🔄\n" +
      "• `حظر لعبه @عضو` / `فك حظر لعبه @عضو` — منع أو السماح لعضو بالمشاركة في الاختبارات 🚫✅\n" +
      "• `#مسح [العدد]` — مسح عدد محدد من الرسائل (من 1 إلى 100) 🧹\n" +
      "• `قفل الشات` — قفل الشات الحالي بحيث يكتب الأدمينستراتور فقط 🔒\n" +
      "• `فتح الشات` — إعادة فتح الشات الحالي للكتابة 🔓"
    );

  return message.reply({ embeds: [embed] });
}

function checkQuizChannelConfiguredAndMatch(message, cfg) {
  if (!cfg.quizChannelId) {
    message.reply("⚠️ لم يتم تحديد روم الاختبارات بعد. استخدم أمر `اعداد الاختبارات` أولًا.");
    return false;
  }
  if (message.channel.id !== cfg.quizChannelId) {
    message.reply(`🚫 أوامر الاختبارات متاحة في <#${cfg.quizChannelId}> فقط.`);
    return false;
  }
  return true;
}

async function handleQuizStartCommand(message) {
  const cfg = getGuildFeatureConfig(message.guild.id);
  if (!cfg.quizEnabled) {
    return message.reply("⛔ نظام الاختبارات متوقف حاليًا.");
  }
  if (!checkQuizChannelConfiguredAndMatch(message, cfg)) {
    return;
  }

  const gQuiz = getGuildQuizData(message.guild.id);
  if (gQuiz.banned[message.author.id]) {
    return message.reply("🚫 أنت محظور من المشاركة في لعبة الاختبارات.");
  }

  if (activeQuizByChannel.has(message.channel.id)) {
    return message.reply("⚠️ يوجد سؤال اختبار جارٍ بالفعل في هذه الروم الآن.");
  }

  const rule = PARSED_RULES[Math.floor(Math.random() * PARSED_RULES.length)];
  const isReverse = Math.random() < 0.5;
  const quizItem = isReverse
    ? {
        mode: "reverse",
        rule,
        promptTitle: "🧠 سؤال اختبار (ما هو القانون؟)",
        promptText:
          `**${rule.answer}**\n\n` +
          `ما هو رمز أو اسم هذا القانون؟\n` +
          `⏳ لديك **${QUIZ_DURATION_MS / 1000} ثانية** للإجابة في هذه الروم (كاملة = **1** نقطة، جزئية/مشابهة = **0.5** نقطة).`,
        modelAnswerText: `${rule.title} — ${rule.answer}`
      }
    : {
        mode: "forward",
        rule,
        promptTitle: "🧠 سؤال اختبار جديد",
        promptText:
          `**ما هو قانون ${rule.title}؟**\n\n` +
          `⏳ لديك **${QUIZ_DURATION_MS / 1000} ثانية** للإجابة في هذه الروم (كاملة = **1** نقطة، جزئية/مشابهة = **0.5** نقطة).`,
        modelAnswerText: rule.answer
      };

  const embed = new EmbedBuilder()
    .setColor(0x3498DB)
    .setTitle(quizItem.promptTitle)
    .setDescription(quizItem.promptText);

  const promptMsg = await message.reply({ embeds: [embed] });
  activeQuizByChannel.set(message.channel.id, true);

  const collector = message.channel.createMessageCollector({
    filter: m => !m.author.bot && !getGuildQuizData(message.guild.id).banned[m.author.id],
    time: QUIZ_DURATION_MS
  });

  let finished = false;

  collector.on("collect", async m => {
    if (finished) return;
    const scoreEarned = evaluateQuizAnswer(quizItem, m.content);
    if (scoreEarned <= 0) return;

    const data = getGuildQuizData(message.guild.id);
    const prevPoints = Number(data.points[m.author.id] || 0);
    const updatedPoints = Number((prevPoints + scoreEarned).toFixed(2));
    data.points[m.author.id] = updatedPoints;
    saveJsonSafe(QUIZ_STORE_FILE, quizStore);

    if (scoreEarned >= 1) {
      finished = true;
      collector.stop("answered_full");
      await m.reply(
        `✅ إجابة كاملة وصحيحة يا <@${m.author.id}>! حصلت على **+1** نقطة (إجمالي نقاطك: **${formatPointsValue(updatedPoints)}**).\n` +
        `📌 **الإجابة النموذجية:** ${quizItem.modelAnswerText}`
      ).catch(() => {});
    } else {
      finished = true;
      collector.stop("answered_partial");
      await m.reply(
        `🟡 إجابة مشابهة/جزئية يا <@${m.author.id}>! حصلت على **+0.5** نقطة (إجمالي نقاطك: **${formatPointsValue(updatedPoints)}**).\n` +
        `📌 **الإجابة النموذجية:** ${quizItem.modelAnswerText}`
      ).catch(() => {});
    }
  });

  collector.on("end", async (_, reason) => {
    activeQuizByChannel.delete(message.channel.id);
    if (!finished && reason !== "answered_full" && reason !== "answered_partial") {
      await promptMsg.reply(
        `⌛ انتهى الوقت ولم يجب أحد.\n📌 **الإجابة الصحيحة:** ${quizItem.modelAnswerText}`
      ).catch(() => {});
    }
  });
}

async function handleQuizPointsCommand(message, mode, args) {
  const cfg = getGuildFeatureConfig(message.guild.id);
  const data = getGuildQuizData(message.guild.id);

  if (mode === "my") {
    if (!checkQuizChannelConfiguredAndMatch(message, cfg)) return;
    const pts = Number(data.points[message.author.id] || 0);
    return message.reply(`⭐ نقاطك الحالية في الاختبارات: **${formatPointsValue(pts)}**`);
  }

  if (mode === "leaderboard") {
    if (!checkQuizChannelConfiguredAndMatch(message, cfg)) return;
    const entries = Object.entries(data.points || {})
      .filter(([, pts]) => Number(pts) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 10);

    if (!entries.length) {
      return message.reply("ℹ️ لا توجد نقاط مسجلة في الاختبارات حاليًا.");
    }

    const lines = entries.map(
      ([userId, pts], idx) => `**${idx + 1}.** <@${userId}> — **${formatPointsValue(pts)}** نقطة`
    );
    const embed = new EmbedBuilder()
      .setColor(0xF1C40F)
      .setTitle("🏆 ترتيب أعلى الأعضاء في الاختبارات")
      .setDescription(lines.join("\n"));

    return message.reply({ embeds: [embed] });
  }

  if (!hasAdminPermission(message.member)) {
    return message.reply("🚫 هذا الأمر متاح لأصحاب صلاحية الأدمنستراتور (Administrator) فقط.");
  }

  if (mode === "reset_all") {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("quiz_reset_confirm")
        .setLabel("🔄 تأكيد تصفير الاختبارات")
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId("quiz_reset_cancel")
        .setLabel("❌ إلغاء")
        .setStyle(ButtonStyle.Secondary)
    );

    const prompt = await message.reply({
      content: "⚠️ هل أنت متأكد من تصفير نقاط الاختبارات فقط؟ (لن يتم المساس بالتوبيخات).",
      components: [row]
    });

    const collector = prompt.createMessageComponentCollector({ time: 30000 });
    collector.on("collect", async interaction => {
      if (interaction.user.id !== message.author.id) {
        return interaction.reply({ content: "⚠️ هذا التأكيد للمسؤول فقط.", ephemeral: true });
      }
      if (interaction.customId === "quiz_reset_cancel") {
        collector.stop("cancelled");
        return interaction.update({ content: "❌ تم إلغاء تصفير الاختبارات.", components: [] });
      }
      quizStore[message.guild.id] = { points: {}, banned: data.banned || {} };
      saveJsonSafe(QUIZ_STORE_FILE, quizStore);
      collector.stop("confirmed");
      return interaction.update({ content: "✅ تم تصفير نقاط الاختبارات بالكامل دون المساس بالتوبيخات.", components: [] });
    });

    collector.on("end", (_, reason) => {
      if (reason === "time") {
        prompt.edit({ content: "⏳ انتهت مهلة التأكيد.", components: [] }).catch(() => {});
      }
    });
    return;
  }

  const targetMember =
    message.mentions.members.first() ||
    (extractMentionId(args) ? await message.guild.members.fetch(extractMentionId(args)).catch(() => null) : null);

  if (!targetMember) {
    return message.reply("⚠️ منشن العضو بشكل صحيح.");
  }

  if (mode === "ban") {
    data.banned[targetMember.id] = true;
    saveJsonSafe(QUIZ_STORE_FILE, quizStore);
    return message.reply(`🚫 تم حظر ${targetMember} من لعبة الاختبارات.`);
  }

  if (mode === "unban") {
    delete data.banned[targetMember.id];
    saveJsonSafe(QUIZ_STORE_FILE, quizStore);
    return message.reply(`✅ تم فك الحظر عن ${targetMember} في لعبة الاختبارات.`);
  }

  const amountMatch = args.match(/(\d+(?:\.\d+)?)/);
  const amount = amountMatch ? Number(amountMatch[1]) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) {
    return message.reply("⚠️ اكتب عدد نقاط صحيح أكبر من 0.");
  }

  const currentPts = Number(data.points[targetMember.id] || 0);
  if (mode === "add") {
    data.points[targetMember.id] = Number((currentPts + amount).toFixed(2));
    saveJsonSafe(QUIZ_STORE_FILE, quizStore);
    return message.reply(
      `➕ تم إضافة **${formatPointsValue(amount)}** نقطة إلى ${targetMember} (الإجمالي: **${formatPointsValue(data.points[targetMember.id])}**).`
    );
  }

  if (mode === "remove") {
    data.points[targetMember.id] = Number(Math.max(0, currentPts - amount).toFixed(2));
    saveJsonSafe(QUIZ_STORE_FILE, quizStore);
    return message.reply(
      `➖ تم خصم **${formatPointsValue(amount)}** نقطة من ${targetMember} (المتبقي: **${formatPointsValue(data.points[targetMember.id])}**).`
    );
  }
}

async function handleLawQuestionMessage(message) {
  const cfg = getGuildFeatureConfig(message.guild.id);
  if (!cfg.lawEnabled || !cfg.lawChannelId || message.channel.id !== cfg.lawChannelId) {
    return false;
  }

  const matchedRule = findMatchingRule(message.content);
  if (!matchedRule) return false;

  const embed = new EmbedBuilder()
    .setColor(0xE67E22)
    .setTitle(`📜 ${matchedRule.title}`)
    .setDescription(matchedRule.answer);

  await message.reply({ embeds: [embed] });
  return true;
}

async function setChannelLockState(message, lock) {
  const channel = message.channel;

  if (!channel || typeof channel.permissionOverwrites?.edit !== "function") {
    return message.reply("⚠️ لا يمكن التحكم في صلاحيات هذه القناة.");
  }

  try {
    await channel.permissionOverwrites.edit(
      message.guild.roles.everyone,
      { SendMessages: lock ? false : null }
    );

    const overwrites = [...channel.permissionOverwrites.cache.values()];
    for (const ow of overwrites) {
      if (ow.id === message.guild.roles.everyone.id) continue;

      if (ow.type === OverwriteType.Role) {
        const role = message.guild.roles.cache.get(ow.id);
        if (role?.permissions.has(PermissionFlagsBits.Administrator)) continue;

        if (lock && ow.allow.has(PermissionFlagsBits.SendMessages)) {
          await channel.permissionOverwrites.edit(ow.id, { SendMessages: false });
        } else if (!lock && ow.deny.has(PermissionFlagsBits.SendMessages)) {
          await channel.permissionOverwrites.edit(ow.id, { SendMessages: null });
        }
      } else if (ow.type === OverwriteType.Member) {
        const member =
          message.guild.members.cache.get(ow.id) ||
          (await message.guild.members.fetch(ow.id).catch(() => null));
        if (member?.permissions.has(PermissionFlagsBits.Administrator)) continue;

        if (lock && ow.allow.has(PermissionFlagsBits.SendMessages)) {
          await channel.permissionOverwrites.edit(ow.id, { SendMessages: false });
        } else if (!lock && ow.deny.has(PermissionFlagsBits.SendMessages)) {
          await channel.permissionOverwrites.edit(ow.id, { SendMessages: null });
        }
      }
    }

    return message.reply(
      lock
        ? "🔒 تم قفل الشات 🫡 الكتابة متاحة للأدمينستراتور فقط."
        : "🔓 تم فتح الشات 🫡 يمكن للجميع الكتابة الآن."
    );
  } catch {
    return message.reply(
      "⚠️ تعذر تعديل صلاحيات القناة. تأكد من صلاحية البوت لإدارة القنوات/الصلاحيات."
    );
  }
}

async function clearMessagesCommand(message, args) {
  const count = Number(args.trim());

  if (!Number.isInteger(count) || count < 1 || count > 100) {
    return message.reply("⚠️ اكتب عدد صحيح من 1 إلى 100. مثال: `#مسح 20`");
  }

  if (!message.channel?.isTextBased() || typeof message.channel.bulkDelete !== "function") {
    return message.reply("⚠️ لا يمكن مسح الرسائل في هذه القناة.");
  }

  const fetched = await message.channel.messages.fetch({ limit: 100 }).catch(() => null);
  if (!fetched) {
    return message.reply("⚠️ تعذر جلب الرسائل من القناة.");
  }

  const candidates = fetched
    .filter(msg => msg.id !== message.id)
    .first(count);

  if (!candidates.length) {
    return message.reply("ℹ️ لا توجد رسائل متاحة للمسح.");
  }

  const deleted = await message.channel.bulkDelete(candidates, true).catch(() => null);
  if (!deleted) {
    return message.reply("⚠️ تعذر مسح الرسائل (تأكد من صلاحية البوت لإدارة الرسائل ومن أن الرسائل أقل من 14 يومًا).");
  }

  const replyMsg = await message.channel.send(
    `🧹 تم مسح **${deleted.size}** رسالة 🫡`
  );

  setTimeout(() => {
    replyMsg.delete().catch(() => {});
  }, 4000);
}

async function showMemberWarnings(message, member, fallbackName = null, own = false) {
  const cfg = getGuildFeatureConfig(message.guild.id);
  const rows = getActiveWarningsForTarget(message.guild.id, member, fallbackName);
  const titleName = member ? member.displayName : fallbackName;

  const embed = new EmbedBuilder()
    .setColor(0xD4A017)
    .setTitle(`📋 توبيخات ${titleName} 🫡`)
    .setFooter({
      text: `📊 إجمالي التوبيخات: ${rows.length}/${MAX_WARNINGS}`
    });

  if (!rows.length) {
    embed.setDescription(
      own
        ? "✅ لا توجد عليك أي توبيخات 🫡"
        : "ℹ️ لا توجد توبيخات نشطة لهذا العضو."
    );
  } else {
    const description = rows.map((row, index) => {
      const cleanReason = (row.reason || "").trim();
      const reasonLine = cleanReason ? `🚨 **${index + 1}) ${cleanReason}**\n` : `🚨 **${index + 1})**\n`;
      return (
        reasonLine +
        `👮‍♂️ المسؤول: ${row.moderator_name}\n` +
        `🕒 التاريخ: ${row.created_at} UTC\n` +
        `📎 الدليل: ${row.evidence_url || "لا يوجد"}`
      );
    }).join("\n\n");

    embed.setDescription(description.slice(0, 4000));
  }

  const replyMsg = await message.reply({ embeds: [embed] });
  scheduleInquiryMessageDelete(replyMsg, cfg.inquiryChannelId);
  return replyMsg;
}

async function showAllWarnings(message) {
  const rows = safeRunStatement(() => statements.allActiveMembers.all(message.guild.id), []) || [];

  if (!rows.length) {
    return message.reply("✅ لا توجد توبيخات نشطة حاليًا 🫡");
  }

  const pageSize = 10;
  let page = 0;

  const render = () => {
    const slice = rows.slice(page * pageSize, (page + 1) * pageSize);

    return new EmbedBuilder()
      .setColor(0xD4A017)
      .setTitle("📋 جميع التوبيخات النشطة 🫡")
      .setDescription(slice.map((row, i) => {
        const rawUid = String(row.user_id || "");
        const isRealDiscordId = /^\d+$/.test(rawUid);
        const who = isRealDiscordId ? `<@${rawUid}>` : `**${row.username || rawUid.replace(/^name:/, "") || "غير معروف"}**`;
        return `🚨 **${page * pageSize + i + 1}.** ${who} — 📊 ${row.total}/${MAX_WARNINGS}`;
      }).join("\n"))
      .setFooter({
        text: `📄 الصفحة ${page + 1} من ${Math.ceil(rows.length / pageSize)}`
      });
  };

  if (rows.length <= pageSize) {
    return message.reply({ embeds: [render()] });
  }

  const controls = () => new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("warnings_prev")
      .setLabel("⬅️ السابق")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page === 0),

    new ButtonBuilder()
      .setCustomId("warnings_next")
      .setLabel("التالي ➡️")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled((page + 1) * pageSize >= rows.length)
  );

  const sent = await message.reply({
    embeds: [render()],
    components: [controls()]
  });

  const collector = sent.createMessageComponentCollector({
    time: 120000
  });

  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: "⚠️ هذه الأزرار للشخص الذي طلب القائمة فقط.",
        ephemeral: true
      });
    }

    page += interaction.customId === "warnings_next" ? 1 : -1;

    await interaction.update({
      embeds: [render()],
      components: [controls()]
    });
  });

  collector.on("end", () => {
    sent.edit({ components: [] }).catch(() => {});
  });
}

async function confirmReset(message) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("reset_confirm")
      .setLabel("🔄 تأكيد التصفير")
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId("reset_cancel")
      .setLabel("❌ إلغاء")
      .setStyle(ButtonStyle.Secondary)
  );

  const prompt = await message.reply({
    content: "⚠️ هل أنت متأكد من تصفير جميع التوبيخات النشطة؟ (لن يتم المساس بنقاط الاختبارات).",
    components: [row]
  });

  const collector = prompt.createMessageComponentCollector({
    time: 30000
  });

  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: "⚠️ هذا التأكيد خاص بالمسؤول الذي بدأ العملية.",
        ephemeral: true
      });
    }

    if (interaction.customId === "reset_cancel") {
      collector.stop("cancelled");
      return interaction.update({
        content: "❌ تم إلغاء التصفير 🫡",
        components: []
      });
    }

    const affected = safeRunStatement(() => statements.allActiveMembers.all(message.guild.id), []) || [];

    safeRunStatement(() => {
      const tx = db.transaction(() => {
        deactivateAllTransaction(
          message.guild.id,
          {
            id: message.author.id,
            username: message.author.username
          },
          affected.length
        );
      });
      tx();
    });

    for (const item of affected) {
      if (!item.user_id || !/^\d+$/.test(String(item.user_id))) continue;
      const member = await message.guild.members
        .fetch(String(item.user_id))
        .catch(() => null);

      if (member) {
        await dm(
          member,
          "🔄 تم تصفير جميع توبيخاتك النشطة في فصيل الشرطة 🫡"
        );
      }
    }

    collector.stop("confirmed");

    await interaction.update({
      content: `✅ تم تصفير التوبيخات النشطة للأعضاء المتأثرين (${affected.length}) 🫡`,
      components: []
    });
  });

  collector.on("end", (_, reason) => {
    if (reason === "time") {
      prompt.edit({
        content: "⏳ انتهت مهلة التأكيد. لم يتم تنفيذ التصفير.",
        components: []
      }).catch(() => {});
    }
  });
}

function buildRankSelectRow(customId, placeholder, optionsList) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(customId)
      .setPlaceholder(placeholder)
      .addOptions(
        optionsList.map((rank, idx) => ({
          label: `${idx + 1}. ${rank}`,
          value: rank
        }))
      )
  );
}

async function handleDemoteCommand(message, args) {
  const target = await resolveTargetForAction(message, args);
  if (target.error) {
    return message.reply(target.error);
  }

  const targetInfo = getTargetKeyAndLabel(target.member, target.fallbackName);
  const reasonText = target.reason || "لكثرة ارتكاب المخالفات";
  const evidence = evidenceFrom(message);
  const evidenceText = evidence.url || "لا يوجد";
  const moderatorMention = getModeratorLabel(message);

  let currentRank = null;
  let newRank = null;

  const currentEmbed = new EmbedBuilder()
    .setColor(0xE65100)
    .setTitle("⬇️ خطوة 1 من 2: اختر الرتبة الحالية")
    .setDescription(
      `👤 **العضو:** ${targetInfo.displayLabel}\n` +
      `📝 **السبب:** ${reasonText}\n\n` +
      "اختر الرتبة الحالية للعضو من القائمة بالأسفل:"
    );

  const promptMsg = await message.reply({
    embeds: [currentEmbed],
    components: [
      buildRankSelectRow(
        "demote_current_rank",
        "اختر الرتبة الحالية...",
        DEMOTION_RANKS
      )
    ]
  });

  const collector = promptMsg.createMessageComponentCollector({
    time: 120000
  });

  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: "⚠️ هذه القائمة خاصة بالمسؤول الذي بدأ أمر خفض الرتبة فقط.",
        ephemeral: true
      });
    }

    if (!interaction.isStringSelectMenu()) return;

    if (interaction.customId === "demote_current_rank") {
      currentRank = interaction.values[0];

      const nextEmbed = new EmbedBuilder()
        .setColor(0xD84315)
        .setTitle("⬇️ خطوة 2 من 2: اختر الرتبة المراد الخفض إليها")
        .setDescription(
          `👤 **العضو:** ${targetInfo.displayLabel}\n` +
          `🎖️ **الرتبة الحالية:** **${currentRank}**\n` +
          `📝 **السبب:** ${reasonText}\n\n` +
          "اختر الرتبة المراد الخفض إليها من القائمة بالأسفل:"
        );

      return interaction.update({
        embeds: [nextEmbed],
        components: [
          buildRankSelectRow(
            "demote_target_rank",
            "اختر الرتبة المراد الخفض إليها...",
            DEMOTION_RANKS
          )
        ]
      });
    }

    if (interaction.customId === "demote_target_rank") {
      newRank = interaction.values[0];
      collector.stop("completed");

      const demoteBody =
        `🚨 **بلاغ هام وعاجل من قطاع الشرطة** 🫡\n` +
        `نحيطكم علمًا بأنه **سيتم خفض رتبة** هذا الشخص **لكثرة ارتكاب المخالفات**:\n\n` +
        `👤 العضو: ${targetInfo.displayLabel}\n` +
        `🎖️ الرتبة الحالية: **${currentRank}**\n` +
        `📉 الرتبة المراد الخفض إليها: **${newRank}**\n` +
        `⭐ ضابط التحقيق المسؤول: ${moderatorMention}\n` +
        `📝 السبب: **${reasonText}**\n` +
        `📎 الدليل: ${evidenceText}\n\n` +
        `📢 **يرجى اتخاذ الإجراء اللازم وإبلاغ القيادة فورًا.**`;

      const reportEmbed = new EmbedBuilder()
        .setColor(0xE65100)
        .setTitle("🚨 ⚖️ [ بلاغ هام وعاجل - خفض رتبة ]")
        .setDescription(demoteBody);

      if (evidence.url && evidence.type.startsWith("image/")) {
        reportEmbed.setImage(evidence.url);
      }

      const mentionedUsers = [...new Set([
        ...(target.member ? [target.member.id] : []),
        message.author.id
      ])];

      if (target.member) {
        await dm(target.member, demoteBody);
      }

      await interaction.update({
        content: "✅ تم إصدار بلاغ خفض الرتبة بنجاح 🫡",
        embeds: [],
        components: []
      });

      return message.channel.send({
        embeds: [reportEmbed],
        allowedMentions: { users: mentionedUsers }
      });
    }
  });

  collector.on("end", (_, reason) => {
    if (reason === "time") {
      promptMsg.edit({
        content: "⏳ انتهت مهلة اختيار الرتبة. أعد كتابة الأمر للبدء من جديد.",
        embeds: [],
        components: []
      }).catch(() => {});
    }
  });
}

async function handleKickCommand(message, args) {
  const target = await resolveTargetForAction(message, args);
  if (target.error) {
    return message.reply(target.error);
  }

  const clearedWarningsCount = clearTargetActiveWarnings(
    message.guild.id,
    target.member,
    target.fallbackName,
    message.author,
    "إزالة التوبيخات تلقائيًا بسبب صدور قرار طرد من الفصيل"
  );

  const targetInfo = getTargetKeyAndLabel(target.member, target.fallbackName);
  const reasonText = target.reason || "لا يوجد";
  const evidence = evidenceFrom(message);
  const evidenceText = evidence.url || "لا يوجد";
  const moderatorMention = getModeratorLabel(message);
  const warningsNote = clearedWarningsCount > 0
    ? `\n🧹 **تم إزالة (${clearedWarningsCount}) توبيخ نشط تلقائيًا بسبب الطرد.**`
    : "";

  const kickBody =
    `🚨 **بلاغ هام وصارم من قطاع الشرطة** 🫡\n` +
    `نحيطكم علمًا بأن هذا الشخص قد قام بمخالفة كبيرة تستحق الطرد، وتم طرده الآن:\n\n` +
    `👤 العضو: ${targetInfo.displayLabel}\n` +
    `⭐ ضابط التحقيق المسؤول: ${moderatorMention}\n` +
    `📝 السبب: **${reasonText}**\n` +
    `📎 الدليل: ${evidenceText}${warningsNote}\n\n` +
    `📢 **يرجى إبلاغ قائد الفصيل بالطرد فورًا.**`;

  const embed = new EmbedBuilder()
    .setColor(0xC62828)
    .setTitle("🚨 ⚖️ [ بلاغ هام وصارم من قطاع الشرطة ]")
    .setDescription(kickBody);

  if (evidence.url && evidence.type.startsWith("image/")) {
    embed.setImage(evidence.url);
  }

  if (target.member) {
    await dm(target.member, kickBody);
  }

  return message.reply({ embeds: [embed] });
}

async function handleWarningMessage(message) {
  if (!message.guild || message.author.bot) return;

  const cfg = getGuildFeatureConfig(message.guild.id);
  scheduleInquiryMessageDelete(message, cfg.inquiryChannelId);

  const content = message.content.trim();
  if (!content) return;

  if (content === "اوامر البوت" || content === "أوامر البوت") {
    return showBotCommands(message);
  }

  if (content === "اعداد التوبيخات" || content === "إعداد التوبيخات") {
    return openInteractiveSetup(message, "warnings");
  }

  if (content === "اعداد الاختبارات" || content === "إعداد الاختبارات" || content === "اعدادات الاختبارات" || content === "إعدادات الاختبارات") {
    return openInteractiveSetup(message, "quiz");
  }

  if (content === "اعداد اسأل عن القانون" || content === "إعداد اسأل عن القانون" || content === "اعدادات اسأل عن القانون" || content === "إعدادات اسأل عن القانون") {
    return openInteractiveSetup(message, "law");
  }

  if (content === "اختبرني") {
    return handleQuizStartCommand(message);
  }

  if (content === "نقاطي") {
    return handleQuizPointsCommand(message, "my", "");
  }

  if (content === "ترتيب") {
    return handleQuizPointsCommand(message, "leaderboard", "");
  }

  if (content === "تصفير الاختبارات") {
    return handleQuizPointsCommand(message, "reset_all", "");
  }

  const adminQuizPrefixes = [
    { prefix: "إضافة نقاط", mode: "add" },
    { prefix: "اضافة نقاط", mode: "add" },
    { prefix: "مسح نقاط", mode: "remove" },
    { prefix: "حظر لعبه", mode: "ban" },
    { prefix: "فك حظر لعبه", mode: "unban" }
  ];

  for (const item of adminQuizPrefixes) {
    if (content === item.prefix || content.startsWith(item.prefix + " ")) {
      const restArgs = content.slice(item.prefix.length).trim();
      return handleQuizPointsCommand(message, item.mode, restArgs);
    }
  }

  if (content === "قفل الشات" || content === "فتح الشات") {
    if (!hasAdminPermission(message.member)) {
      return message.reply(
        "🚫 هذا الأمر متاح لأصحاب صلاحية الأدمنستراتور (Administrator) فقط."
      );
    }

    return setChannelLockState(message, content === "قفل الشات");
  }

  if (content === "#مسح" || content.startsWith("#مسح ")) {
    if (!hasAdminPermission(message.member)) {
      return message.reply(
        "🚫 هذا الأمر متاح لأصحاب صلاحية الأدمنستراتور (Administrator) فقط."
      );
    }

    const clearArgs = content.slice("#مسح".length).trim();
    return clearMessagesCommand(message, clearArgs);
  }

  if (content === "توبيخاتي" || content === "عقوباتي") {
    if (!cfg.inquiryChannelId) {
      return message.reply(
        "⚠️ لم يتم تحديد روم الاستفسار بعد. يرجى استخدام أمر `اعداد التوبيخات` أولًا."
      );
    }

    if (message.channel.id !== cfg.inquiryChannelId) {
      return message.reply(
        `🚫 مينفعش تسأل عن عقوباتك هنا، روح شات استفسر عن عقوباتك <#${cfg.inquiryChannelId}> 🫡`
      );
    }

    return showMemberWarnings(message, message.member, null, true);
  }

  const commands = [
    "مسح توبيخات",
    "مسح توبيخ",
    "تصفير توبيخات",
    "تصفير",
    "جميع التوبيخات",
    "خفض رتبة",
    "توبيخات",
    "توبيخ",
    "طرد"
  ];

  const command = commands.find(item =>
    content === item || content.startsWith(item + " ")
  );

  if (command) {
    if (!hasLeadershipPermission(message.member, message.guild.id)) {
      return message.reply(
        "🚫 ليس لديك صلاحية استخدام هذا الأمر. الصلاحية للأدمن أو أصحاب الرتبة المحددة فقط."
      );
    }

    if (!ensurePunishmentChannel(message, cfg, command)) {
      return;
    }

    if (command === "خفض رتبة") {
      const demoteArgs = content.slice(command.length).trim();
      return handleDemoteCommand(message, demoteArgs);
    }

    if (command === "طرد") {
      const kickArgs = content.slice(command.length).trim();
      return handleKickCommand(message, kickArgs);
    }

    const args = content.slice(command.length).trim();

    if (command === "تصفير" || command === "تصفير توبيخات") {
      return confirmReset(message);
    }

    if (command === "جميع التوبيخات" || (command === "توبيخات" && !args)) {
      return showAllWarnings(message);
    }

    if (command === "توبيخ") {
      const target = await resolveTargetForAction(message, args);
      if (target.error) {
        return message.reply(target.error);
      }

      const currentCount = getWarningCountForTarget(
        message.guild.id,
        target.member,
        target.fallbackName
      );

      if (currentCount >= MAX_WARNINGS) {
        return message.reply(
          `🚨 هذا الشخص وصل بالفعل إلى الحد الإداري الأقصى ${MAX_WARNINGS}/${MAX_WARNINGS}.`
        );
      }

      const targetInfo = getTargetKeyAndLabel(target.member, target.fallbackName);
      const moderatorMention = getModeratorLabel(message);
      const evidence = evidenceFrom(message);
      const cleanReason = target.reason;
      const dbReason = cleanReason || " ";

      const dbResult = safeRunStatement(() =>
        statements.addWarning.run({
          guild_id: message.guild.id,
          user_id: targetInfo.dbUserId,
          username: targetInfo.username,
          reason: dbReason,
          moderator_id: message.author.id,
          moderator_name: message.author.username,
          evidence_url: evidence.url,
          evidence_type: evidence.type
        })
      );

      const warning = {
        id: dbResult?.lastInsertRowid ?? null,
        user_id: targetInfo.dbUserId,
        username: targetInfo.username,
        reason: dbReason,
        evidence_url: evidence.url
      };

      logWarning(
        message.guild.id,
        "WARNING_ADDED",
        warning,
        message.author
      );

      const total = currentCount + 1;
      const reachedMax = total === MAX_WARNINGS;

      let autoResetNote = "";
      if (reachedMax) {
        clearTargetActiveWarnings(
          message.guild.id,
          target.member,
          target.fallbackName,
          message.author,
          "تصفير تلقائي بسبب اكتمال الحد الأقصى للتوبيخات"
        );
        autoResetNote =
          `\n🔄 **تم تصفير التوبيخات بسبب اكتمال التلات توبيخات لهذا العضو** 🫡`;
      }

      const reasonBlock = cleanReason
        ? `📝 سبب التوبيخ:\n> **${cleanReason}**\n`
        : `📝 سبب التوبيخ:\n`;
      const evidenceLine = `\n📎 الدليل: ${evidence.url || "لا يوجد"}`;
      const leadershipNotice = reachedMax
        ? `\n\n🚨 **تنبيه عاجل للقيادة** 🫡 تم اكتمال عدد التوبيخات لهذا العضو، يرجى إبلاغ القائد لخفض رتبته.`
        : "";

      const reportBody =
        `⚠️ تنبيه عاجل من فصيل الشرطة 🫡\n` +
        `تم رصد مخالفة أمنية صارمة وسلوك غير قانوني يخالف لوائح الخدمة:\n\n` +
        `👤 العضو المخالف: ${targetInfo.displayLabel}\n` +
        `⭐ ضابط التحقيق المسؤول: ${moderatorMention}\n` +
        reasonBlock +
        `🔢 إجمالي التوبيخات الحالية: \`${total}/${MAX_WARNINGS}\`${evidenceLine}${leadershipNotice}${autoResetNote}`;

      const embed = new EmbedBuilder()
        .setColor(0xD32F2F)
        .setTitle("🚨 ⚖️ [ بلاغ أمني رسمي وصارم - قطاع الشرطة ]")
        .setDescription(reportBody);

      if (evidence.url && evidence.type.startsWith("image/")) {
        embed.setImage(evidence.url);
      }

      const mentionedUsers = [...new Set([
        ...(target.member ? [target.member.id] : []),
        message.author.id
      ])];

      await message.channel.send({
        embeds: [embed],
        allowedMentions: { users: mentionedUsers }
      });

      if (target.member) {
        await dm(
          target.member,
          `🚨 ⚖️ [ بلاغ أمني رسمي وصارم - قطاع الشرطة ]\n\n` +
          reportBody
        );
      }

      return;
    }

    if (command === "مسح توبيخ" || command === "مسح توبيخات") {
      const target = await resolveTargetForAction(message, args);
      if (target.error) {
        return message.reply(target.error);
      }

      const warnings = getActiveWarningsForTarget(
        message.guild.id,
        target.member,
        target.fallbackName
      );

      if (!warnings.length) {
        return message.reply("ℹ️ هذا الشخص ليس لديه توبيخات نشطة.");
      }

      const selected = command === "مسح توبيخ"
        ? [warnings[warnings.length - 1]]
        : warnings;

      safeRunStatement(() => {
        const remove = db.transaction(() => {
          for (const warning of selected) {
            statements.deactivateOne.run(warning.id);

            logWarning(
              message.guild.id,
              command === "مسح توبيخ"
                ? "WARNING_DELETED"
                : "USER_WARNINGS_CLEARED",
              warning,
              message.author,
              `تم حذف التوبيخ رقم ${warning.id}`
            );
          }
        });
        remove();
      });

      const remaining = getWarningCountForTarget(
        message.guild.id,
        target.member,
        target.fallbackName
      );
      const targetInfo = getTargetKeyAndLabel(target.member, target.fallbackName);
      const moderatorMention = getModeratorLabel(message);

      if (target.member) {
        await dm(
          target.member,
          `✅ تم حذف ${selected.length} من توبيخاتك الإدارية 🫡\n` +
          `⭐ ضابط التحقيق المسؤول عن مسح التوبيخ: ${moderatorMention}\n` +
          `🔢 إجمالي التوبيخات الحالية: \`${remaining}/${MAX_WARNINGS}\``
        );
      }

      return message.reply(
        command === "مسح توبيخ"
          ? `🗑️ تم حذف آخر توبيخ للعضو ${targetInfo.displayLabel} 🫡 المتبقي: \`${remaining}/${MAX_WARNINGS}\`.`
          : `🧹 تم حذف جميع التوبيخات النشطة للعضو ${targetInfo.displayLabel} 🫡 المتبقي: \`${remaining}/${MAX_WARNINGS}\`.`
      );
    }

    if (command === "توبيخات") {
      const target = await resolveTargetForAction(message, args);
      if (target.error) {
        return showAllWarnings(message);
      }

      return showMemberWarnings(message, target.member, target.fallbackName, false);
    }
  }

  await handleLawQuestionMessage(message);
}

module.exports = { handleWarningMessage };
