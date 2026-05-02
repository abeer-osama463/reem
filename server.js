
import express from "express";
import multer from "multer";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import OpenAI from "openai";

dotenv.config();

if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === 'PUT_YOUR_KEY_HERE') {
  console.error('Please set a valid OPENAI_API_KEY in .env file');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("."));

const upload = multer({ dest: "uploads/" });

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

function extractMessageContent(message) {
  if (!message) return "";
  const content = message.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map(item => item?.text || item?.value || "").join("");
  }
  return message?.text || "";
}

async function createCompletionWithRetry(params, maxRetries = 3) {
  let attempt = 0;
  while (true) {
    try {
      return await openai.chat.completions.create(params);
    } catch (err) {
      attempt += 1;
      const status = err.status || err.response?.status || err?.code;
      if (status === 429 && attempt < maxRetries) {
        const delay = 500 * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
}

app.post("/analyze", upload.single("image"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "لم يتم إرسال صورة." });
  }

  const cleanup = () => {
    try {
      if (req.file.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    } catch (cleanupError) {
      console.warn("Cleanup failed:", cleanupError.message);
    }
  };

  try {
    const imgBase64 = fs.readFileSync(req.file.path, { encoding: "base64" });
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `قم بتحليل هذه الصورة وقدم معلومات مفصلة عما تراه. أجب ب JSON صالح فقط في هذا التنسيق بالضبط:

{
  "description": "وصف مفصل لمحتوى الصورة، بما في ذلك العناصر الرئيسية والخلفية وأي عناصر بارزة",
  "mood": "المزاج العام أو الأجواء في الصورة (مثل سعيد، هادئ، درامي، نشيط)",
  "colors": ["#hex1", "#hex2", "#hex3", "#hex4"],
  "objects": ["list", "of", "detected", "objects"],
  "scene": "نوع المشهد أو البيئة (مثل داخلي، خارجي، حضري، طبيعي)",
  "emotions": "أي مشاعر أو انطباعات تنقلها الصورة"
}

لا تضمن أي نص أو شرح خارج JSON.`
            },
            {
              type: "image_url",
              image_url: {
                url: `data:${req.file.mimetype};base64,${imgBase64}`
              }
            }
          ]
        }
      ]
    });

    const rawContent = extractMessageContent(response.choices?.[0]?.message);
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    const content = jsonMatch ? jsonMatch[0] : rawContent;
    const result = JSON.parse(content);
    res.json(result);
  } catch (e) {
    console.error("Error analyzing image:", e);
    res.status(500).json({ error: e.message || "حدث خطأ أثناء تحليل الصورة." });
  } finally {
    cleanup();
  }
});

app.listen(3000, () => console.log("🔥 Server running"));