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

type UploadStep = "code" | "caption" | "video";

interface UploadState {
  step: UploadStep;
  code?: string;
  caption?: string;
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

  const lines = videos.map((v) => {
    const source = v.telegramFileId ? "Telegram file" : v.videoUrl ?? "no source";
    return `ID: ${v.id} | Code: ${v.code}\nCaption: ${v.caption}\nSource: ${source}`;
  });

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

// Handle text messages — upload flow steps (code, caption) and public code lookup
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
        await ctx.reply(
          `A video with code "${text}" already exists. Enter a different code:`
        );
        return;
      }

      session.code = text;
      session.step = "caption";
      await ctx.reply("Enter the caption for this video:");
      return;
    }

    if (session.step === "caption") {
      session.caption = text;
      session.step = "video";
      await ctx.reply("Now send the video file:");
      return;
    }

    if (session.step === "video") {
      await ctx.reply("Please send a video file, not text.");
      return;
    }
  }

  // Public code lookup
  const [video] = await db
    .select()
    .from(videosTable)
    .where(eq(videosTable.code, text));

  if (!video) {
    await ctx.reply("No video found for that code.");
    return;
  }

  if (video.telegramFileId) {
    await ctx.replyWithVideo(video.telegramFileId, { caption: video.caption });
  } else if (video.videoUrl) {
    await ctx.reply(`${video.caption}\n\n${video.videoUrl}`);
  } else {
    await ctx.reply(`${video.caption}\n\n(No video source available.)`);
  }
});

// Handle video files — captures the file_id during admin upload flow
bot.on("message:video", async (ctx) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  if (!isAdmin(userId)) {
    await ctx.reply("Send a secret code to unlock a video.");
    return;
  }

  const session = uploadSessions.get(userId);

  if (!session || session.step !== "video") {
    await ctx.reply(
      "Use /upload to start adding a new video."
    );
    return;
  }

  const { code, caption } = session;
  if (!code || !caption) {
    await ctx.reply("Something went wrong. Please run /upload again.");
    uploadSessions.delete(userId);
    return;
  }

  // Use the highest quality file_id available
  const video = ctx.message.video;
  const fileId = video.file_id;

  const [saved] = await db
    .insert(videosTable)
    .values({
      code,
      caption,
      videoUrl: null,
      telegramFileId: fileId,
      uploadedBy: ADMIN_TELEGRAM_ID,
    })
    .returning();

  uploadSessions.delete(userId);

  logger.info({ videoId: saved.id, fileId }, "Video uploaded via bot");
  await ctx.reply(
    `Video saved.\n\nCode: ${saved.code}\nCaption: ${saved.caption}`
  );
});

bot.catch((err) => {
  logger.error({ err: err.error }, "Bot error");
});

logger.info("Starting Telegram bot...");
bot.start();
