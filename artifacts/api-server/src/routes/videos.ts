import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, videosTable } from "@workspace/db";
import {
  UploadVideoBody,
  LookupVideoQueryParams,
  DeleteVideoParams,
  ListVideosResponse,
  LookupVideoResponse,
} from "@workspace/api-zod";
import { logger } from "../lib/logger";

const ADMIN_TELEGRAM_ID = "5634337045";

const router: IRouter = Router();

router.post("/videos", async (req, res): Promise<void> => {
  const parsed = UploadVideoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { code, caption, videoUrl, telegramUserId } = parsed.data;

  if (telegramUserId !== ADMIN_TELEGRAM_ID) {
    res.status(401).json({ error: "Unauthorized: not admin" });
    return;
  }

  const existing = await db
    .select()
    .from(videosTable)
    .where(eq(videosTable.code, code));

  if (existing.length > 0) {
    res.status(409).json({ error: "A video with this code already exists" });
    return;
  }

  const [video] = await db
    .insert(videosTable)
    .values({ code, caption, videoUrl, uploadedBy: telegramUserId })
    .returning();

  req.log.info({ videoId: video.id }, "Video uploaded");
  res.status(201).json(video);
});

router.get("/videos/lookup", async (req, res): Promise<void> => {
  const parsed = LookupVideoQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { code } = parsed.data;

  const [video] = await db
    .select()
    .from(videosTable)
    .where(eq(videosTable.code, code));

  if (!video) {
    res.status(404).json({ error: "No video found for this code" });
    return;
  }

  res.json(LookupVideoResponse.parse(video));
});

router.get("/videos/admin/list", async (req, res): Promise<void> => {
  const telegramUserId = req.query["telegramUserId"];

  if (telegramUserId !== ADMIN_TELEGRAM_ID) {
    res.status(401).json({ error: "Unauthorized: not admin" });
    return;
  }

  const videos = await db
    .select()
    .from(videosTable)
    .orderBy(videosTable.createdAt);

  res.json(ListVideosResponse.parse(videos));
});

router.delete("/videos/:id", async (req, res): Promise<void> => {
  const telegramUserId = req.query["telegramUserId"];

  if (telegramUserId !== ADMIN_TELEGRAM_ID) {
    res.status(401).json({ error: "Unauthorized: not admin" });
    return;
  }

  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const parsed = DeleteVideoParams.safeParse({ id: parseInt(rawId, 10) });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [video] = await db
    .delete(videosTable)
    .where(eq(videosTable.id, parsed.data.id))
    .returning();

  if (!video) {
    res.status(404).json({ error: "Video not found" });
    return;
  }

  logger.info({ videoId: parsed.data.id }, "Video deleted");
  res.sendStatus(204);
});

export default router;
