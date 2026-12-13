require("dotenv").config();

const { Client, GatewayIntentBits, Partials } = require("discord.js");
const config = require("./src/config");
const { initializeDatabase, closeDatabase } = require("./src/database");
const { handleWarningMessage } = require("./src/commands/warnings");
const { scheduleBackups } = require("./src/lib/backup");

if (!process.env.DISCORD_TOKEN) {
  console.error("خطأ: أضف DISCORD_TOKEN داخل ملف .env");
  process.exit(1);
}

initializeDatabase();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel, Partials.Message]
});

client.once("ready", () => {
  console.log(`تم تشغيل ${client.user.tag}`);
  scheduleBackups();
});

client.on("messageCreate", async message => {
  try {
    await handleWarningMessage(message, client);
  } catch (error) {
    console.error("خطأ أثناء تنفيذ الأمر:", error);
    if (message.channel?.isTextBased()) {
      await message.reply("حدث خطأ أثناء تنفيذ الأمر. راجع سجل تشغيل البوت.").catch(() => {});
    }
  }
});

process.on("SIGINT", () => {
  closeDatabase();
  client.destroy();
  process.exit(0);
});

process.on("SIGTERM", () => {
  closeDatabase();
  client.destroy();
  process.exit(0);
});

client.login(process.env.DISCORD_TOKEN);
