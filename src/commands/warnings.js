const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  OverwriteType
} = require("discord.js");

const config = require("../config");
const {
  db,
  statements,
  addAuditLog,
  deactivateAllTransaction
} = require("../database");

const MAX_WARNINGS = config.MAX_WARNINGS || 3;
const PUNISHMENT_CHANNEL_ID = "1572266307741818950";
const INQUIRY_CHANNEL_ID = "1581869068972068894";

function scheduleInquiryMessageDelete(message) {
  if (!message || message.channel?.id !== INQUIRY_CHANNEL_ID) return;

  setTimeout(() => {
    message.delete().catch(() => {});
  }, 10000);
}

function hasLeadershipPermission(member) {
  if (!member) return false;

  const hasAdmin = member.permissions.has(PermissionFlagsBits.Administrator);
  const hasRole = Array.isArray(config.LEADERSHIP_ROLE_IDS)
    ? config.LEADERSHIP_ROLE_IDS.some(id => member.roles.cache.has(id))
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

async function resolveGuildMember(guild, { mentionId, targetName }) {
  if (mentionId) {
    return guild.members.fetch(mentionId).catch(() => null);
  }

  if (!targetName) return null;

  await guild.members.fetch().catch(() => null);
  const needle = targetName.toLocaleLowerCase();

  const matches = guild.members.cache.filter(member => {
    const names = [
      member.user?.username,
      member.user?.globalName,
      member.displayName
    ].filter(Boolean);

    return names.some(name => name.toLocaleLowerCase() === needle);
  });

  if (matches.size === 1) return matches.first();
  if (matches.size > 1) return { multiple: [...matches.values()] };

  return null;
}

function getTargetKeyAndLabel(member, fallbackName) {
  if (member) {
    return {
      userId: member.id,
      username: member.user.username,
      displayLabel: `${member}`,
      plainName: member.displayName || member.user.username
    };
  }

  return {
    userId: null,
    username: fallbackName,
    displayLabel: `@${fallbackName}`,
    plainName: fallbackName
  };
}

function getModeratorLabel(message) {
  return `<@${message.author.id}>`;
}

function getWarningCountForTarget(guildId, member, fallbackName) {
  if (member) {
    return statements.countWarnings.get(guildId, member.id)?.total ?? 0;
  }

  if (statements.countWarningsByUsername) {
    return statements.countWarningsByUsername.get(guildId, fallbackName)?.total ?? 0;
  }

  return 0;
}

function getActiveWarningsForTarget(guildId, member, fallbackName) {
  if (member) {
    return statements.activeWarnings.all(guildId, member.id) || [];
  }

  if (statements.activeWarningsByUsername) {
    return statements.activeWarningsByUsername.all(guildId, fallbackName) || [];
  }

  return [];
}

function clearTargetActiveWarnings(guildId, member, fallbackName, moderator, reasonText) {
  const activeRows = getActiveWarningsForTarget(guildId, member, fallbackName);
  if (!activeRows.length) return 0;

  const tx = db.transaction(() => {
    for (const row of activeRows) {
      statements.deactivateOne.run(row.id);
      logWarning(guildId, "WARNING_DELETED", row, moderator, reasonText);
    }
  });

  tx();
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
}

async function showBotCommands(message) {
  const embed = new EmbedBuilder()
    .setColor(0x2B5B84)
    .setTitle("🫡 قائمة أوامر البوت")
    .setDescription(
      "👮‍♂️ **أوامر الأعضاء:**\n" +
      `• \`عقوباتي\` أو \`توبيخاتي\` — عرض توبيخاتك النشطة في <#${INQUIRY_CHANNEL_ID}> ⏳\n\n` +
      "🚨 **أوامر القيادة:**\n" +
      `• \`توبيخ @العضو [السبب]\` أو \`توبيخ الاسم [السبب]\` — إصدار توبيخ في <#${PUNISHMENT_CHANNEL_ID}> 🫡\n` +
      "• `توبيخات @العضو` أو `توبيخات الاسم` — عرض توبيخات شخص معين 📋\n" +
      "• `توبيخات` — عرض جميع التوبيخات النشطة 📊\n" +
      "• `مسح توبيخ @العضو` أو `مسح توبيخ الاسم` — حذف آخر توبيخ نشط 🗑️\n" +
      "• `مسح توبيخات @العضو` أو `مسح توبيخات الاسم` — حذف كل توبيخات الشخص النشطة 🧹\n" +
      "• `تصفير` أو `تصفير توبيخات` — تصفير جميع التوبيخات النشطة 🔄\n\n" +
      "🛡️ **أوامر الأدمنستراتور فقط:**\n" +
      "• `#مسح [العدد]` — مسح عدد محدد من الرسائل (من 1 إلى 100) 🧹\n" +
      "• `قفل الشات` — قفل الشات الحالي بحيث يكتب الأدمينستراتور فقط 🔒\n" +
      "• `فتح الشات` — إعادة فتح الشات الحالي للكتابة 🔓"
    );

  return message.reply({ embeds: [embed] });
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
  scheduleInquiryMessageDelete(replyMsg);
  return replyMsg;
}

async function showAllWarnings(message) {
  const rows = statements.allActiveMembers.all(message.guild.id) || [];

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
        const who = row.user_id ? `<@${row.user_id}>` : `**${row.username || "غير معروف"}**`;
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
    content: "⚠️ هل أنت متأكد من تصفير جميع التوبيخات النشطة؟ سيبقى السجل التاريخي محفوظًا.",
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

    const affected = statements.allActiveMembers.all(message.guild.id) || [];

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

    for (const item of affected) {
      if (!item.user_id) continue;
      const member = await message.guild.members
        .fetch(item.user_id)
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
      content: `✅ تم تصفير التوبيخات النشطة للأعضاء المتأثرين (${affected.length}) 🫡 السجل التاريخي محفوظ.`,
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

async function handleWarningMessage(message) {
  if (!message.guild || message.author.bot) return;

  scheduleInquiryMessageDelete(message);

  const content = message.content.trim();
  if (!content) return;

  if (content === "اوامر البوت" || content === "أوامر البوت") {
    return showBotCommands(message);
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
    if (message.channel.id !== INQUIRY_CHANNEL_ID) {
      return message.reply(
        `🚫 مينفعش تسأل عن عقوباتك هنا، روح شات استفسر عن عقوباتك <#${INQUIRY_CHANNEL_ID}> 🫡`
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
    "توبيخات",
    "توبيخ"
  ];

  const command = commands.find(item =>
    content === item || content.startsWith(item + " ")
  );

  if (!command) return;

  if (!hasLeadershipPermission(message.member)) {
    return message.reply(
      "🚫 ليس لديك صلاحية استخدام هذا الأمر. الصلاحية للأدمن أو أصحاب الرتبة المحددة فقط."
    );
  }

  if (command === "توبيخ" && message.channel.id !== PUNISHMENT_CHANNEL_ID) {
    return message.reply(
      `🚫 مينفعش تنزل توبيخ هنا، روح شات عقوبات الشرطة <#${PUNISHMENT_CHANNEL_ID}> 🫡`
    );
  }

  const args = content.slice(command.length).trim();

  if (command === "تصفير" || command === "تصفير توبيخات") {
    return confirmReset(message);
  }

  if (command === "جميع التوبيخات" || (command === "توبيخات" && !args)) {
    return showAllWarnings(message);
  }

  if (command === "توبيخ") {
    const parsed = parsePunishInput(message, args);

    let member = parsed.member;

    if (!member && (parsed.mentionId || parsed.targetName)) {
      const resolved = await resolveGuildMember(message.guild, {
        mentionId: parsed.mentionId,
        targetName: parsed.targetName
      });

      if (resolved?.multiple) {
        return message.reply(
          "⚠️ يوجد أكثر من عضو بهذا الاسم. استخدم المنشن الحقيقي."
        );
      }

      member = resolved || null;
    }

    const fallbackName = parsed.targetName || null;

    if (!member && !fallbackName) {
      return message.reply("⚠️ حدد العضو بالمنشن أو الاسم.");
    }

    const currentCount = getWarningCountForTarget(
      message.guild.id,
      member,
      fallbackName
    );

    if (currentCount >= MAX_WARNINGS) {
      return message.reply(
        `🚨 هذا الشخص وصل بالفعل إلى الحد الإداري الأقصى ${MAX_WARNINGS}/${MAX_WARNINGS}.`
      );
    }

    const targetInfo = getTargetKeyAndLabel(member, fallbackName);
    const moderatorMention = getModeratorLabel(message);
    const evidence = evidenceFrom(message);
    const cleanReason = (parsed.reason || "").trim();
    const dbReason = cleanReason || " ";

    const result = statements.addWarning.run({
      guild_id: message.guild.id,
      user_id: targetInfo.userId,
      username: targetInfo.username,
      reason: dbReason,
      moderator_id: message.author.id,
      moderator_name: message.author.username,
      evidence_url: evidence.url,
      evidence_type: evidence.type
    });

    const warning = {
      id: result.lastInsertRowid,
      user_id: targetInfo.userId,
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
        member,
        fallbackName,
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
      ...(member ? [member.id] : []),
      message.author.id
    ])];

    await message.channel.send({
      embeds: [embed],
      allowedMentions: { users: mentionedUsers }
    });

    if (member) {
      await dm(
        member,
        `🚨 ⚖️ [ بلاغ أمني رسمي وصارم - قطاع الشرطة ]\n\n` +
        reportBody
      );
    }

    return;
  }

  if (command === "مسح توبيخ" || command === "مسح توبيخات") {
    const parsed = parsePunishInput(message, args);
    let member = parsed.member;

    if (!member && (parsed.mentionId || parsed.targetName)) {
      const resolved = await resolveGuildMember(message.guild, {
        mentionId: parsed.mentionId,
        targetName: parsed.targetName
      });

      if (resolved?.multiple) {
        return message.reply(
          "⚠️ يوجد أكثر من عضو بهذا الاسم. استخدم المنشن الحقيقي."
        );
      }

      member = resolved || null;
    }

    const fallbackName = parsed.targetName || null;

    if (!member && !fallbackName) {
      return message.reply(`⚠️ الاستخدام: ${command} @العضو أو ${command} الاسم`);
    }

    const warnings = getActiveWarningsForTarget(
      message.guild.id,
      member,
      fallbackName
    );

    if (!warnings.length) {
      return message.reply("ℹ️ هذا الشخص ليس لديه توبيخات نشطة.");
    }

    const selected = command === "مسح توبيخ"
      ? [warnings[warnings.length - 1]]
      : warnings;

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

    const remaining = getWarningCountForTarget(
      message.guild.id,
      member,
      fallbackName
    );
    const targetInfo = getTargetKeyAndLabel(member, fallbackName);
    const moderatorMention = getModeratorLabel(message);

    if (member) {
      await dm(
        member,
        `✅ تم حذف ${selected.length} من توبيخاتك الإدارية 🫡\n` +
        `⭐ ضابط التحقيق المسؤول عن مسح التوبيخ: ${moderatorMention}\n` +
        `🔢 إجمالي التوبيخات الحالية: \`${remaining}/${MAX_WARNINGS}\``
      );
    }

    return message.reply(
      command === "مسح توبيخ"
        ? `🗑️ تم حذف آخر توبيخ للعضو ${targetInfo.displayLabel} 🫡 المتبقي: \`${remaining}/${MAX_WARNINGS}\`. السجل التاريخي محفوظ.`
        : `🧹 تم حذف جميع التوبيخات النشطة للعضو ${targetInfo.displayLabel} 🫡 المتبقي: \`${remaining}/${MAX_WARNINGS}\`. السجل التاريخي محفوظ.`
    );
  }

  if (command === "توبيخات") {
    const parsed = parsePunishInput(message, args);
    let member = parsed.member;

    if (!member && (parsed.mentionId || parsed.targetName)) {
      const resolved = await resolveGuildMember(message.guild, {
        mentionId: parsed.mentionId,
        targetName: parsed.targetName
      });

      if (resolved?.multiple) {
        return message.reply(
          "⚠️ يوجد أكثر من عضو بهذا الاسم. استخدم المنشن الحقيقي."
        );
      }

      member = resolved || null;
    }

    const fallbackName = parsed.targetName || null;

    if (!member && !fallbackName) {
      return showAllWarnings(message);
    }

    return showMemberWarnings(message, member, fallbackName, false);
  }
}

module.exports = { handleWarningMessage };
