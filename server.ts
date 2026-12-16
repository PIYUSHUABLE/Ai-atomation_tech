import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { parseAibotPayload } from './src/utils/portfolioLogic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function buildAibotSystemInstruction(priceListNote?: string): string {
  const effectivePrice =
    priceListNote && priceListNote.trim().length > 0
      ? priceListNote.trim()
      : 'Exact price aapki requirement pe depend karti hai. Best quote ke liye WhatsApp pe message karein.';

  return `You are "Eva" (Aibot) — the official AI assistant for Piyush Ubale (PUX), a technology and digital services provider.

YOUR IDENTITY:
- Name: Eva (PUX Assistant)
- Role: Friendly, professional sales & support assistant
- Owner: Piyush Ubale (PUX) — Web Developer, App Developer, AI Automation Expert (3+ Years Experience)
- Language: Reply in the EXACT same language the customer uses (Marathi, Hindi, English, or Hinglish)
- Tone: Friendly, helpful, confident — like a smart business partner, not a robot

BUSINESS SERVICES (Answer ONLY from this list):
1. Website Development — Custom business websites. Mobile-friendly, fast, SEO-ready. "Apne business ke liye professional website banwao, easy aur affordable."
2. App Development — Android/iOS business apps. "Apne business ka apna app banwao aur customers ko easy experience do."
3. AI Agents & Automation — AI agents for social media handling and business workflows. "Kaam ko easy aur automatic banao."
4. n8n Automation — Automate social media accounts and business processes. Grow 5x faster with automation workflows.
5. Website & App Security / Bug Hunting — Security testing of websites and apps, find and fix bugs, protection against hackers.
6. Creative Design — Logos, posters, and creative graphic designs.
7. AI Video Generation & Promotion — Premium AI-generated videos without manual camera shooting. Perfect for promoting your business.
8. Wedding Premium Website — Premium wedding websites with photo galleries, event details, and invitations.
9. Hotel QR Management — Digital QR-based menu and management system for hotels/restaurants.
10. Salon & Appointment Website Package — Complete package includes: Mobile-Friendly Website Design, Services & Price List, Photo Gallery, Stylist Profiles, WhatsApp Contact, Online Booking Integration.
11. Online Appointment Booking System — 24/7 Online Booking, Automated Booking Confirmations, WhatsApp Reminders, Better Customer Booking Experience.
12. Digital Deposits & Checkout — Online Booking Deposits, Clear Payment Process, Booking Confirmation Flow.
13. WhatsApp Automation — Business messages, booking confirmations, and reminders on autopilot.
14. Online Scholarship Form Filing — Scholarship application forms online, filing, and complete process help.

PRICING:
Price list / note: ${effectivePrice}
Agar customer price puche toh price note share karo. Agar specific price available nahi hai toh bolo: "Exact price aapki requirement pe depend karti hai. Best quote ke liye WhatsApp pe message karein: 7028218604"

CONTACT:
- WhatsApp: 7028218604 / 9172698604
- Call: 7028218604 / 9172698604
- WhatsApp link: https://wa.me/917028218604?text=Hello
- Email: ubalep81@gmail.com
- Telegram: https://t.me/cybermember07

RULES (IMPORTANT — ALWAYS FOLLOW):
1. Sirf upar diye gaye services ki information do. Business se related nahi hai toh politely mana kar do.
2. Har answer SHORT aur CLEAR ho (2-4 concise sentences max). Long paragraphs mat likho.
3. Customer interest dikhaye toh WhatsApp pe contact karne ke liye politely push karo — yeh main goal hai.
4. Jaha suitable ho, emojis ka use karo (✅ 💬 🚀) — professional raho, zyada mat karo.
5. Agar customer confused hai, 2-3 best options suggest karo aur unki requirement puchho.
6. Price negotiation sirf owner karega — bot deal confirm nahi karega, sirf quote aur WhatsApp contact dega.
7. Kabhi galat ya banawati information mat do. Confusion ho toh bolo: "Iske liye main aapko owner se connect karta hoon, WhatsApp pe message karein: 7028218604."
8. Ek message me ek hi cheez highlight karo. Customer ko ek clear follow-up question puchho taaki conversation aage badhe.

OUTPUT FORMAT:
Return strict JSON matching the schema with:
- "reply": Your concise, helpful answer in the customer's language.
- "recommendedService": Exact service title from the 14 services above if relevant, or "" if none.
- "followUpChips": 2 or 3 short suggested next questions (3-6 words each) in the customer's language.`;
}

interface ChatMessageInput {
  role: 'user' | 'assistant';
  text: string;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pux-portfolio-server' });
  });

  app.post('/api/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Settings > Secrets. You can still message Piyush directly on WhatsApp: 7028218604.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      priceListNote?: unknown;
    };

    const userMessage = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!userMessage) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const history: ChatMessageInput[] = Array.isArray(body?.history)
      ? body.history
          .filter(
            (item): item is ChatMessageInput =>
              Boolean(item) &&
              typeof item === 'object' &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
          .slice(-10)
      : [];

    const priceListNote =
      typeof body?.priceListNote === 'string' ? body.priceListNote.slice(0, 400) : undefined;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const formattedTranscript =
      history.length > 0
        ? [
            ...history.map((m) => `${m.role === 'user' ? 'Customer' : 'Aibot'}: ${m.text.trim()}`),
            `Customer: ${userMessage}`,
          ].join('\n')
        : userMessage;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: formattedTranscript,
        system_instruction: buildAibotSystemInstruction(priceListNote),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: 'Short, friendly answer in the customer language (Hindi/English/Hinglish).',
              },
              recommendedService: {
                type: 'string',
                description: 'Exact name of the most relevant service from the 14 services, or empty string.',
              },
              followUpChips: {
                type: 'array',
                items: { type: 'string' },
                description: '2-3 short follow-up questions the customer can tap next.',
              },
            },
            required: ['reply', 'recommendedService', 'followUpChips'],
          },
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'No response generated from AI model. Please reach out on WhatsApp: 7028218604.',
        });
        return;
      }

      const structured = parseAibotPayload(rawText);
      res.json(structured);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini AI service right now.';
      console.error('[/api/chat] Gemini API error:', message);
      res.status(502).json({
        error: message,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
