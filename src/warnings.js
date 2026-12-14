const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");
const config = require("../config");
const { db, statements, addAuditLog, deactivateAllTransaction } = require("../database");

function isLeader(member) {
  return Boolean(member && config.LEADERSHIP_ROLE_IDS.length &&
    config.LEADERSHIP_ROLE_IDS.some(id => member.roles.cache.has(id)));
}

function parseLeadingTargetAndRest(text) {
  const trimmed = text.trim();
  const mention = trimmed.match(/^(<@!?(\d+)>)(?:\s+([\s\S]+))?$/);
  if (mention) return { id: mention[2], rest: mention[3] || "" };
  const firstSpace = trimmed.search(/\s/);
  if (firstSpace === -1) return { name: trimmed, rest: "" };
  return { name: trimmed.slice(0, firstSpace), rest: trimmed.slice(firstSpace).trim() };
}

async function resolveMember(guild, target) {
  if (target.id) return guild.members.fetch(target.id).catch(() => null);
  await guild.members.fetch();
  const needle = target.name.toLocaleLowerCase();
  const matches = guild.members.cache.filter(member => {
    const names = [member.user.username, member.user.globalName, member.displayName].filter(Boolean);
    return names.some(name => name.toLocaleLowerCase() === needle);
  });
  if (matches.size === 1) return matches.first();
  if (matches.size > 1) return { multiple: [...matches.values()] };
  return null;
}

function evidenceFrom(message) {
  const file = message.attachments.find(item => {
    const type = item.contentType || "";
    return type.startsWith("image/") || type.startsWith("video/");
  });
  return file ? { url: file.url, type: file.contentType || "unknown" } : { url: null, type: null };
}

async function dm(member, text) {
  try { await member.send(text); return true; }
  catch { return false; }
}

function logWarning(guildId, action, warning, moderator, details = null) {
  addAuditLog({
    guild_id: guildId, action, warning_id: warning?.id ?? null,
    user_id: warning?.user_id ?? null, username: warning?.username ?? null,
    moderator_id: moderator.id, moderator_name: moderator.username,
    reason: warning?.reason ?? null, evidence_url: warning?.evidence_url ?? null, details
  });
}

async function showMemberWarnings(message, member) {
  const rows = statements.activeWarnings.all(message.guild.id, member.id);
  const embed = new EmbedBuilder().setColor(0xD4A017)
    .setTitle(`توبيخات ${member.displayName}`)
    .setFooter({ text: `إجمالي التوبيهات: ${rows.length}/${config.MAX_WARNINGS}` });
  if (!rows.length) embed.setDescription("لا توجد توبيهات نشطة.");
  else {
    const description = rows.map((row, index) =>
      `**${index + 1}) ${row.reason}**\n` +
      `المسؤول: ${row.moderator_name}\n` +
      `التاريخ: ${row.created_at} UTC\n` +
      `الدليل: ${row.evidence_url || "لا يوجد"}`
    ).join("\n\n");
    embed.setDescription(description.slice(0, 4000));
  }
  return message.reply({ embeds: [embed] });
}

async function showAllWarnings(message) {
  const rows = statements.allActiveMembers.all(message.guild.id);
  if (!rows.length) return message.reply("لا توجد توبيهات نشطة حاليًا.");
  const pageSize = 10;
  let page = 0;
  const render = () => {
    const slice = rows.slice(page * pageSize, (page + 1) * pageSize);
    const embed = new EmbedBuilder().setColor(0xD4A017)
      .setTitle("جميع التوبيهات النشطة")
      .setDescription(slice.map((row, i) =>
        `**${page * pageSize + i + 1}.** <@${row.user_id}> — ${row.total}/3`
      ).join("\n"))
      .setFooter({ text: `الصفحة ${page + 1} من ${Math.ceil(rows.length / pageSize)}` });
    return embed;
  };
  if (rows.length <= pageSize) return message.reply({ embeds: [render()] });
  const controls = () => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("warnings_prev").setLabel("السابق").setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
    new ButtonBuilder().setCustomId("warnings_next").setLabel("التالي").setStyle(ButtonStyle.Secondary).setDisabled((page + 1) * pageSize >= rows.length)
  );
  const sent = await message.reply({ embeds: [render()], components: [controls()] });
  const collector = sent.createMessageComponentCollector({ time: 120000 });
  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({ content: "هذه الأزرار للشخص الذي طلب القائمة فقط.", ephemeral: true });
    }
    page += interaction.customId === "warnings_next" ? 1 : -1;
    await interaction.update({ embeds: [render()], components: [controls()] });
  });
  collector.on("end", () => sent.edit({ components: [] }).catch(() => {}));
}

async function confirmReset(message, client) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("reset_confirm").setLabel("تأكيد التصفير").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("reset_cancel").setLabel("إلغاء").setStyle(ButtonStyle.Secondary)
  );
  const prompt = await message.reply({
    content: "⚠️ هل أنت متأكد من تصفير جميع التوبيهات النشطة؟ سيبقى السجل التاريخي محفوظًا.",
    components: [row]
  });
  const collector = prompt.createMessageComponentCollector({ time: 30000 });
  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({ content: "هذا التأكيد خاص بالمسؤول الذي بدأ العملية.", ephemeral: true });
    }
    if (interaction.customId === "reset_cancel") {
      collector.stop();
      return interaction.update({ content: "تم إلغاء التصفير.", components: [] });
    }
    const affected = statements.allActiveMembers.all(message.guild.id);
    const tx = db.transaction(() => deactivateAllTransaction(message.guild.id,
      { id: message.author.id, username: message.author.username }, affected.length));
    tx();
    for (const item of affected) {
      const member = await message.guild.members.fetch(item.user_id).catch(() => null);
      if (member) await dm(member, "تم تصفير جميع توبيهاتك النشطة في فصيل الشرطة.");
    }
    collector.stop();
    await interaction.update({ content: `تم تصفير التوبيهات النشطة للأعضاء المتأثرين (${affected.length}). السجل التاريخي محفوظ.`, components: [] });
  });
  collector.on("end", (_, reason) => {
    if (reason === "time") prompt.edit({ content: "انتهت مهلة التأكيد. لم يتم تنفيذ التصفير.", components: [] }).catch(() => {});
  });
}

async function handleWarningMessage(message) {
  if (!message.guild || message.author.bot) return;
  const content = message.content.trim();
  if (!content) return;

  if (content === "توبيخاتي") {
    if (config.INQUIRY_CHANNEL_ID && message.channel.id !== config.INQUIRY_CHANNEL_ID) return;
    return showMemberWarnings(message, message.member);
  }

  const commands = ["مسح توبيخات", "مسح توبيخ", "تصفير توبيخات", "جميع التوبيخات", "توبيخات", "توبيخ"];
  const command = commands.find(item => content === item || content.startsWith(item + " "));
  if (!command) return;

  if (!isLeader(message.member)) return message.reply("ليس لديك صلاحية استخدام أوامر إدارة التوبيهات.");
  if (config.PUNISHMENT_CHANNEL_ID && message.channel.id !== config.PUNISHMENT_CHANNEL_ID) {
    return message.reply("يرجى استخدام أوامر العقوبات في قناة العقوبات المخصصة.");
  }

  const args = content.slice(command.length).trim();
  if (command === "تصفير توبيخات") return confirmReset(message);

  if (command === "جميع التوبيخات") return showAllWarnings(message);

  if (command === "توبيخ") {
    const parsed = parseLeadingTargetAndRest(args);
    if (!parsed.name || !parsed.rest) return message.reply("الاستخدام: توبيخ @العضو السبب");
    const member = await resolveMember(message.guild, parsed.id ? { id: parsed.id } : { name: parsed.name });
    if (member?.multiple) return message.reply("وجدت أكثر من عضو بهذا الاسم. استخدم المنشن الحقيقي لتحديد العضو.");
    if (!member) return message.reply("لم أجد العضو. تأكد من الاسم أو استخدم المنشن.");
    const count = statements.countWarnings.get(message.guild.id, member.id).total;
    if (count >= config.MAX_WARNINGS) return message.reply("هذا العضو وصل بالفعل إلى الحد الإداري الأقصى 3/3.");
    const evidence = evidenceFrom(message);
    const result = statements.addWarning.run({
      guild_id: message.guild.id, user_id: member.id, username: member.user.username,
      reason: parsed.rest, moderator_id: message.author.id, moderator_name: message.author.username,
      evidence_url: evidence.url, evidence_type: evidence.type
    });
    const warning = { id: result.lastInsertRowid, user_id: member.id, username: member.user.username,
      reason: parsed.rest, evidence_url: evidence.url };
    logWarning(message.guild.id, "WARNING_ADDED", warning, message.author);
    const total = count + 1;
    const embed = new EmbedBuilder().setColor(0xD32F2F).setTitle("تم إصدار عقوبة")
      .setDescription(`تم إصدار عقوبة للشرطي/ة: ${member}\n\nالسبب: ${parsed.rest}\n\nعدد التوبيخات: ${total}/3\n\nالدليل: ${evidence.url || "لا يوجد"}`);
    if (evidence.url && evidence.type.startsWith("image/")) embed.setImage(evidence.url);
    await message.channel.send({ embeds: [embed] });
    await dm(member, `تم إصدار توبيخ إداري لك في فصيل الشرطة.\nالسبب: ${parsed.rest}\nعدد توبيهاتك: ${total}/3\nالدليل: ${evidence.url || "لا يوجد"}`);
    if (total === 3 && config.LEADERSHIP_ALERT_CHANNEL_ID) {
      const channel = await message.guild.channels.fetch(config.LEADERSHIP_ALERT_CHANNEL_ID).catch(() => null);
      if (channel?.isTextBased()) await channel.send(`⚠️ تنبيه القيادة: ${member} وصل إلى 3/3 توبيهات. القرار النهائي للقيادة.`);
    }
    return;
  }

  const parsed = parseLeadingTargetAndRest(args);
  if (!parsed.name || parsed.rest) return message.reply("حدد عضوًا واحدًا. مثال: توبيخات @العضو");
  const member = await resolveMember(message.guild, parsed.id ? { id: parsed.id } : { name: parsed.name });
  if (member?.multiple) return message.reply("يوجد أكثر من عضو بهذا الاسم. استخدم المنشن الحقيقي.");
  if (!member) return message.reply("لم أجد العضو. تأكد من الاسم.");

  if (command === "توبيخات") return showMemberWarnings(message, member);

  const warnings = statements.activeWarnings.all(message.guild.id, member.id);
  if (!warnings.length) return message.reply("هذا العضو ليس لديه توبيهات نشطة.");

  const selected = command === "مسح توبيخ" ? [warnings[warnings.length - 1]] : warnings;
  const remove = db.transaction(() => {
    for (const warning of selected) {
      statements.deactivateOne.run(warning.id);
      logWarning(message.guild.id, command === "مسح توبيخ" ? "WARNING_DELETED" : "USER_WARNINGS_CLEARED",
        warning, message.author, `تم حذف التوبيخ رقم ${warning.id}`);
    }
  });
  remove();
  const remaining = statements.countWarnings.get(message.guild.id, member.id).total;
  await dm(member, `تم حذف ${selected.length} من توبيهاتك الإدارية.\nعدد توبيهاتك الحالي: ${remaining}/3`);
  return message.reply(`تم حذف ${selected.length} توبيخ بنجاح. العدد الحالي: ${remaining}/3. تم الاحتفاظ بالسجل التاريخي.`);
}

module.exports = { handleWarningMessage };
