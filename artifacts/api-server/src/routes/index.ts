import { Router, type IRouter } from "express";
import healthRouter from "./health";
import avatarsRouter from "./avatars";
import openaiRouter from "./openai/index";
import emotionRouter from "./emotion";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/avatars", avatarsRouter);
router.use("/openai", openaiRouter);
router.use("/openai", emotionRouter);

export default router;
