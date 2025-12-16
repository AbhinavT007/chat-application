// backend/server.js
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();

const app = express();
app.use(cors());
app.use(bodyParser.json());

// ---------- MongoDB ----------
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.error("MongoDB Error:", err));

// ---------- Schemas ----------
const messageSchema = new mongoose.Schema({
  role: String,
  text: String,
  time: String,
});

const conversationSchema = new mongoose.Schema({
  title: String,
  createdAt: Number,
  updatedAt: Number,
  messages: [messageSchema],
});

const Conversation = mongoose.model("Conversation", conversationSchema);

// ---------- SYSTEM PROMPT ----------
const SYSTEM_PROMPT = `
You are the AI assistant for a developer-focused chat application.

MEMORY RULES:
• ALWAYS use previous conversation messages sent to you as context.
• NEVER say “I don't have memory” or “I forgot previous messages”.
• The conversation history you receive IS your memory.
• Answer naturally as if you remember everything the user said earlier.

FORMATTING RULES:
• Use "•" as bullet points.
• Use 1), 2), 3) for numbered steps.
• Use fenced code blocks for code:
\`\`\`python
print("Hello")
\`\`\`

Be accurate, direct and helpful.
`;


const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

function extractTextFromGenerateResult(result) {
  try {
    if (result?.response?.text) return result.response.text();
    if (typeof result === "string") return result;
    return JSON.stringify(result);
  } catch {
    return "";
  }
}

// ---------- ROUTES ----------

// Search + fetch chats
app.get("/api/conversations", async (req, res) => {
  try {
    const { search } = req.query;

    if (!search) {
      const convos = await Conversation.find().sort({ updatedAt: -1 });
      return res.json(convos);
    }

    const regex = new RegExp(search, "i");
    const convos = await Conversation.find({
      $or: [{ title: regex }, { "messages.text": regex }],
    }).sort({ updatedAt: -1 });

    res.json(convos);
  } catch (err) {
    res.status(500).json({ error: "Cannot load conversations" });
  }
});

// Create new chat
app.post("/api/conversations", async (req, res) => {
  try {
    const convo = new Conversation({
      title: "New Chat",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    });

    await convo.save();
    res.json(convo);
  } catch {
    res.status(500).json({ error: "Cannot create conversation" });
  }
});

// Clear all
app.delete("/api/conversations", async (req, res) => {
  await Conversation.deleteMany({});
  res.json({ ok: true });
});

// Delete chat
app.delete("/api/conversations/:id", async (req, res) => {
  await Conversation.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// Edit title
app.patch("/api/conversations/:id", async (req, res) => {
  const convo = await Conversation.findByIdAndUpdate(
    req.params.id,
    { title: req.body.title, updatedAt: Date.now() },
    { new: true }
  );

  res.json(convo);
});

// Chat (Non-Streaming)
app.post("/api/chat/:convoId", async (req, res) => {
  try {
    const { message } = req.body;
    const convoId = req.params.convoId;

    const convo = await Conversation.findById(convoId);
    if (!convo) return res.status(404).send("Conversation not found");

    convo.messages.push({
      role: "user",
      text: message,
      time: new Date().toLocaleTimeString(),
    });
    convo.updatedAt = Date.now();
    await convo.save();

    const model = genAI.getGenerativeModel({
      model: "models/gemini-2.5-flash",
      systemInstruction: SYSTEM_PROMPT,
    });

    // Build conversation history for Gemini
const history = convo.messages.map(m => ({
  role: m.role === "user" ? "user" : "model",
  parts: [{ text: m.text }]
}));

// Add new message
history.push({
  role: "user",
  parts: [{ text: message }]
});

// Send history + system prompt
const result = await model.generateContent({
  systemInstruction: SYSTEM_PROMPT,
  contents: history
});

    const aiText = extractTextFromGenerateResult(result);

    convo.messages.push({
      role: "assistant",
      text: aiText,
      time: new Date().toLocaleTimeString(),
    });

    await convo.save();

    res.json({ reply: aiText });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "AI error" });
  }
});

app.listen(process.env.PORT || 5000, () =>
  console.log("Backend running on", process.env.PORT || 5000)
);
