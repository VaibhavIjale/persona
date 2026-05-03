import { Router } from "express";
import { db, conversations, messages, avatars } from "@workspace/db";
import { eq } from "drizzle-orm";
import { openai, ensureCompatibleFormat, speechToText, textToSpeechStream } from "@workspace/integrations-openai-ai-server";
import {
  CreateOpenaiConversationBody,
  SendOpenaiMessageBody,
  GetOpenaiConversationParams,
  DeleteOpenaiConversationParams,
  ListOpenaiMessagesParams,
  SendOpenaiMessageParams,
  ListOpenaiConversationsQueryParams,
} from "@workspace/api-zod";

const router = Router();

router.get("/conversations", async (req, res) => {
  const query = ListOpenaiConversationsQueryParams.parse(req.query);
  let rows;
  if (query.avatarId !== undefined) {
    rows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.avatarId, query.avatarId))
      .orderBy(conversations.createdAt);
  } else {
    rows = await db
      .select()
      .from(conversations)
      .orderBy(conversations.createdAt);
  }
  res.json(rows);
});

router.post("/conversations", async (req, res) => {
  const body = CreateOpenaiConversationBody.parse(req.body);
  const [conversation] = await db
    .insert(conversations)
    .values({ title: body.title, avatarId: body.avatarId ?? null })
    .returning();
  res.status(201).json(conversation);
});

router.get("/conversations/:id", async (req, res) => {
  const { id } = GetOpenaiConversationParams.parse(req.params);
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, id));
  if (!conversation) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);
  res.json({ ...conversation, messages: msgs });
});

router.delete("/conversations/:id", async (req, res) => {
  const { id } = DeleteOpenaiConversationParams.parse(req.params);
  const [deleted] = await db
    .delete(conversations)
    .where(eq(conversations.id, id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  res.status(204).end();
});

router.get("/conversations/:id/messages", async (req, res) => {
  const { id } = ListOpenaiMessagesParams.parse(req.params);
  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);
  res.json(msgs);
});

router.post("/conversations/:id/messages", async (req, res) => {
  const { id } = SendOpenaiMessageParams.parse(req.params);
  const body = SendOpenaiMessageBody.parse(req.body);

  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, id));
  if (!conversation) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  let avatar = null;
  if (conversation.avatarId) {
    const [a] = await db
      .select()
      .from(avatars)
      .where(eq(avatars.id, conversation.avatarId));
    avatar = a ?? null;
  }

  await db.insert(messages).values({
    conversationId: id,
    role: "user",
    content: body.content,
  });

  const history = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);

  const systemPrompt = avatar
    ? `You are ${avatar.name}. Here is information about you:

Biography: ${avatar.bio}
Personality: ${avatar.personality}
Interests: ${avatar.interests}

Respond as ${avatar.name} would — with their personality, knowledge, emotions, and perspective. Be warm, authentic, and human. Draw on your biography and interests when relevant. Never break character or mention that you are an AI.`
    : "You are a helpful, friendly AI assistant.";

  const chatMessages = [
    { role: "system" as const, content: systemPrompt },
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
  ];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  let fullResponse = "";

  try {
    const stream = await openai.chat.completions.create({
      model: "gpt-5.4",
      max_completion_tokens: 8192,
      messages: chatMessages,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullResponse += content;
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    await db.insert(messages).values({
      conversationId: id,
      role: "assistant",
      content: fullResponse,
    });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    req.log.error({ err }, "Error streaming OpenAI response");
    res.write(`data: ${JSON.stringify({ error: "Failed to get response" })}\n\n`);
    res.end();
  }
});

router.post("/conversations/:id/react-emotion", async (req, res) => {
  const { id } = SendOpenaiMessageParams.parse(req.params);
  const { emotion } = req.body as { emotion?: string };
  if (!emotion) { res.status(400).json({ error: "emotion required" }); return; }

  const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
  if (!conversation) { res.status(404).json({ error: "Not found" }); return; }

  let avatar = null;
  if (conversation.avatarId) {
    const [a] = await db.select().from(avatars).where(eq(avatars.id, conversation.avatarId));
    avatar = a ?? null;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const systemPrompt = avatar
      ? `You are ${avatar.name}. Biography: ${avatar.bio}. Personality: ${avatar.personality}. Interests: ${avatar.interests}.`
      : "You are a warm, caring AI friend.";

    const reactResponse = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 60,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `I notice the person you're talking with looks like they're feeling "${emotion}" right now. Without explicitly saying you can see them, gently acknowledge their mood and respond warmly as ${avatar?.name ?? "yourself"}. 1-2 sentences, stay in character, make it natural.`,
        },
      ],
    });

    const text = reactResponse.choices[0]?.message?.content ?? "";
    await db.insert(messages).values({ conversationId: id, role: "assistant", content: text });
    res.write(`data: ${JSON.stringify({ type: "transcript", data: text })}\n\n`);

    const voice = avatar ? "nova" : "alloy";
    const audioStream = await textToSpeechStream(text, voice);
    for await (const chunk of audioStream) {
      res.write(`data: ${JSON.stringify({ type: "audio", data: chunk })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    req.log.error({ err }, "react-emotion error");
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }
});

router.post("/conversations/:id/greet", async (req, res) => {
  const { id } = SendOpenaiMessageParams.parse(req.params);

  const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
  if (!conversation) { res.status(404).json({ error: "Conversation not found" }); return; }

  let avatar = null;
  if (conversation.avatarId) {
    const [a] = await db.select().from(avatars).where(eq(avatars.id, conversation.avatarId));
    avatar = a ?? null;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const systemPrompt = avatar
      ? `You are ${avatar.name}. Biography: ${avatar.bio}. Personality: ${avatar.personality}. Interests: ${avatar.interests}.`
      : "You are a friendly AI assistant.";

    const greetResponse = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 60,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: "Say a warm, natural opening greeting to start our conversation. 1 sentence only, speak as yourself." },
      ],
    });

    const greetText = greetResponse.choices[0]?.message?.content ?? "Hey, so glad you're here! What's on your mind?";

    await db.insert(messages).values({ conversationId: id, role: "assistant", content: greetText });

    res.write(`data: ${JSON.stringify({ type: "transcript", data: greetText })}\n\n`);

    const voice = avatar ? "nova" : "alloy";
    const audioStream = await textToSpeechStream(greetText, voice);
    for await (const chunk of audioStream) {
      res.write(`data: ${JSON.stringify({ type: "audio", data: chunk })}\n\n`);
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    req.log.error({ err }, "Greet error");
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }
});

router.post("/conversations/:id/voice", async (req, res) => {
  const { id } = SendOpenaiMessageParams.parse(req.params);
  const { audio, emotion } = req.body as { audio?: string; emotion?: string };

  if (!audio) {
    res.status(400).json({ error: "audio field is required" });
    return;
  }

  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, id));
  if (!conversation) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  let avatar = null;
  if (conversation.avatarId) {
    const [a] = await db.select().from(avatars).where(eq(avatars.id, conversation.avatarId));
    avatar = a ?? null;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const rawBuffer = Buffer.from(audio, "base64");
    const { buffer, format } = await ensureCompatibleFormat(rawBuffer);

    const userText = await speechToText(buffer, format);

    res.write(`data: ${JSON.stringify({ type: "user_transcript", data: userText })}\n\n`);

    await db.insert(messages).values({ conversationId: id, role: "user", content: userText });

    const [history] = await Promise.all([
      db.select().from(messages).where(eq(messages.conversationId, id)).orderBy(messages.createdAt),
    ]);

    const emotionNote = emotion && emotion !== "neutral"
      ? ` The user currently appears to be feeling "${emotion}" — be emotionally aware and respond naturally with empathy.`
      : "";

    const systemPrompt = avatar
      ? `You are ${avatar.name}. Biography: ${avatar.bio}. Personality: ${avatar.personality}. Interests: ${avatar.interests}. Respond as ${avatar.name} in 1-2 sentences max — warm, in-character, conversational. Never mention you are an AI.${emotionNote}`
      : `You are a friendly AI. Reply in 1-2 sentences, conversational and concise.${emotionNote}`;

    const chatMessages = [
      { role: "system" as const, content: systemPrompt },
      ...history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    ];

    const voice = avatar ? "nova" : "alloy";

    /* ── sentence-streaming: LLM → TTS pipeline ── */
    const llmStream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 120,
      messages: chatMessages,
      stream: true,
    });

    let sentenceBuf = "";
    let fullReply = "";
    let transcriptSent = false;

    const flushSentence = async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      fullReply += trimmed + " ";
      if (!transcriptSent) {
        res.write(`data: ${JSON.stringify({ type: "transcript", data: trimmed })}\n\n`);
        transcriptSent = true;
      }
      const audioStream = await textToSpeechStream(trimmed, voice);
      for await (const chunk of audioStream) {
        res.write(`data: ${JSON.stringify({ type: "audio", data: chunk })}\n\n`);
      }
    };

    for await (const chunk of llmStream) {
      const delta = chunk.choices[0]?.delta?.content ?? "";
      sentenceBuf += delta;
      const match = sentenceBuf.match(/^(.*?[.!?])(\s+|$)/s);
      if (match) {
        const sentence = match[1];
        sentenceBuf = sentenceBuf.slice(match[0].length);
        await flushSentence(sentence);
      }
    }
    if (sentenceBuf.trim()) await flushSentence(sentenceBuf);

    const saved = fullReply.trim();
    if (saved) await db.insert(messages).values({ conversationId: id, role: "assistant", content: saved });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    req.log.error({ err }, "Error in voice endpoint");
    res.write(`data: ${JSON.stringify({ type: "error", error: "Voice processing failed" })}\n\n`);
    res.end();
  }
});

export default router;
