import { Router } from "express";
import { db, avatars } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  CreateAvatarBody,
  UpdateAvatarBody,
  GetAvatarParams,
  DeleteAvatarParams,
  UpdateAvatarParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/", async (req, res) => {
  const rows = await db.select().from(avatars).orderBy(avatars.createdAt);
  res.json(rows);
});

router.post("/", async (req, res) => {
  const body = CreateAvatarBody.parse(req.body);
  const [avatar] = await db.insert(avatars).values(body).returning();
  res.status(201).json(avatar);
});

router.get("/:id", async (req, res) => {
  const { id } = GetAvatarParams.parse(req.params);
  const [avatar] = await db.select().from(avatars).where(eq(avatars.id, id));
  if (!avatar) {
    res.status(404).json({ error: "Avatar not found" });
    return;
  }
  res.json(avatar);
});

router.put("/:id", async (req, res) => {
  const { id } = UpdateAvatarParams.parse(req.params);
  const body = UpdateAvatarBody.parse(req.body);
  const updateData = Object.fromEntries(
    Object.entries(body).filter(([, v]) => v !== undefined)
  );
  const [avatar] = await db
    .update(avatars)
    .set(updateData)
    .where(eq(avatars.id, id))
    .returning();
  if (!avatar) {
    res.status(404).json({ error: "Avatar not found" });
    return;
  }
  res.json(avatar);
});

router.delete("/:id", async (req, res) => {
  const { id } = DeleteAvatarParams.parse(req.params);
  const [deleted] = await db
    .delete(avatars)
    .where(eq(avatars.id, id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Avatar not found" });
    return;
  }
  res.status(204).end();
});

export default router;
