import { Bot } from "grammy";
import { eq } from "drizzle-orm";
import { db, videosTable } from "@workspace/db";
import pino from "pino";

const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  ...(process.env.NODE_ENV !== "production"
    ? { transport: { target: "pino-pretty", options: { colorize: true } } }
    : {}),
});

const ADMIN_TELEGRAM_ID = "5634337045";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  logger.error("TELEGRAM_BOT_TOKEN is not set");
  process.exit(1);
}

const bot = new Bot(token);

type UploadStep = "code" | "url" | "caption";

interface UploadState {
  step: UploadStep;
  code?: string;
  url?: string;
}

const uploadSessions = new Map<number, UploadState>();

function isAdmin(userId: number): boolean {
  return String(userId) === ADMIN_TELEGRAM_ID;
}

bot.command("start", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  if (isAdmin(userId)) {
    await ctx.reply(
      "Welcome, Admin.\n\n" +
        "Commands:\n" +
        "/upload — Add a new video to the vault\n" +
        "/list — List all videos\n" +
        "/delete <id> — Delete a video by ID\n\n" +
        "Or send a code to look up any video."
    );
  } else {
    await ctx.reply(
      "Welcome to the Video Vault.\n\n" +
        "Send a secret code to unlock and receive a video."
    );
  }
});

bot.command("upload", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId || !isAdmin(userId)) {
    await ctx.reply("Unauthorized.");
    return;
  }

  uploadSessions.set(userId, { step: "code" });
  await ctx.reply("Enter the secret code for this video:");
});

bot.command("list", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId || !isAdmin(userId)) {
    await ctx.reply("Unauthorized.");
    return;
  }

  const videos = await db
    .select()
    .from(videosTable)
    .orderBy(videosTable.createdAt);

  if (videos.length === 0) {
    await ctx.reply("No videos in the vault yet.");
    return;
  }

  const lines = videos.map(
    (v) => `ID: ${v.id} | Code: ${v.code}\nCaption: ${v.caption}\n${v.videoUrl}`
  );

  await ctx.reply(lines.join("\n\n---\n\n"));
});

bot.command("delete", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId || !isAdmin(userId)) {
    await ctx.reply("Unauthorized.");
    return;
  }

  const rawId = ctx.match?.trim();
  const id = rawId ? parseInt(rawId, 10) : NaN;

  if (isNaN(id)) {
    await ctx.reply("Usage: /delete <id>");
    return;
  }

  const [deleted] = await db
    .delete(videosTable)
    .where(eq(videosTable.id, id))
    .returning();

  if (!deleted) {
    await ctx.reply(`No video found with ID ${id}.`);
    return;
  }

  logger.info({ videoId: id }, "Video deleted via bot");
  await ctx.reply(`Deleted video with code "${deleted.code}".`);
});

bot.on("message:text", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  const text = ctx.message.text.trim();

  if (isAdmin(userId) && uploadSessions.has(userId)) {
    const session = uploadSessions.get(userId)!;

    if (session.step === "code") {
      const existing = await db
        .select()
        .from(videosTable)
        .where(eq(videosTable.code, text));

      if (existing.length > 0) {
        await ctx.reply(`A video with code "${text}" already exists. Enter a different code:`);
        return;
      }

      session.code = text;
      session.step = "url";
      await ctx.reply("Enter the video URL:");
      return;
    }

    if (session.step === "url") {
      session.url = text;
      session.step = "caption";
      await ctx.reply("Enter the caption for this video:");
      return;
    }

    if (session.step === "caption") {
      const { code, url } = session;
      uploadSessions.delete(userId);

      if (!code || !url) {
        await ctx.reply("Something went wrong. Please run /upload again.");
        return;
      }

      const [video] = await db
        .insert(videosTable)
        .values({
          code,
          videoUrl: url,
          caption: text,
          uploadedBy: ADMIN_TELEGRAM_ID,
        })
        .returning();

      logger.info({ videoId: video.id }, "Video uploaded via bot");
      await ctx.reply(
        `Video saved.\n\nCode: ${video.code}\nCaption: ${video.caption}\nURL: ${video.videoUrl}`
      );
      return;
    }
  }

  const [video] = await db
    .select()
    .from(videosTable)
    .where(eq(videosTable.code, text));

  if (!video) {
    await ctx.reply("No video found for that code.");
    return;
  }

  await ctx.reply(`${video.caption}\n\n${video.videoUrl}`);
});

bot.catch((err) => {
  logger.error({ err: err.error }, "Bot error");
});

logger.info("Starting Telegram bot...");
bot.start();
