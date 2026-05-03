import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

const VALID_EMOTIONS = ["happy", "sad", "neutral", "excited", "thinking", "empathetic", "surprised", "concerned"];

router.post("/emotion", async (req, res) => {
  const { imageBase64 } = req.body as { imageBase64?: string };

  if (!imageBase64) {
    res.status(400).json({ error: "imageBase64 is required" });
    return;
  }

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 12,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${imageBase64}`,
                detail: "low",
              },
            } as any,
            {
              type: "text",
              text: "Look at this person's facial expression. What is their primary emotion? Reply with ONLY one word from this list: happy, sad, neutral, excited, thinking, empathetic, surprised, concerned. Just the single word, nothing else.",
            },
          ],
        },
      ],
    });

    const raw = response.choices[0]?.message?.content?.toLowerCase().trim() ?? "neutral";
    const emotion = VALID_EMOTIONS.find((e) => raw.includes(e)) ?? "neutral";
    res.json({ emotion });
  } catch (err) {
    req.log.error({ err }, "Emotion detection failed");
    res.json({ emotion: "neutral" });
  }
});

export default router;
