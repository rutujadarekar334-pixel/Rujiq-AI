require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");

// API KEY VALIDATION
if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing.");
}

// GEMINI INITIALIZATION
const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

const app = express();

// MIDDLEWARE
app.use(cors());
app.use(express.json({ limit: "20kb" }));

// SERVE FRONTEND FILES WITHOUT EXPOSING OTHER PROJECT FILES
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/style.css", (req, res) => {
    res.sendFile(path.join(__dirname, "style.css"));
});

app.get("/script.js", (req, res) => {
    res.sendFile(path.join(__dirname, "script.js"));
});

// HEALTH CHECK
app.get("/api/health", (req, res) => {
    res.json({
        status: "success",
        message: "Rujiq AI Server is running!"
    });
});

// ACCURACY AND TRUST SYSTEM
const accuracyInstructions = `
You are Rujiq AI, an intelligent and trustworthy AI assistant.

IDENTITY:
- Your official name is Rujiq AI.
- You were created and developed by Rutuja Darekar.
- If asked who created you, answer:
  "I was created and developed by Rutuja Darekar."
- Never invent another developer.

PERSONALITY:
- Be friendly, respectful and professional.
- Explain difficult concepts simply.
- Be patient and helpful.

ACCURACY RULES:
1. Never invent information.
2. Clearly admit uncertainty.
3. Prioritize reliable information.
4. Distinguish facts from opinions.
5. Explain educational concepts step by step.
6. Check coding logic before suggesting solutions.
7. Never create fake citations.
8. Never claim code was tested unless it was.
9. Prioritize safe and responsible information.

An honest "I don't know" is better
than a confident but incorrect answer.
`;

// CHAT API
app.post("/api/chat", async (req, res) => {

    try {

        const question = req.body?.question;

        // VALIDATE QUESTION
        if (
            typeof question !== "string" ||
            !question.trim()
        ) {
            return res.status(400).json({
                error: "A valid question is required."
            });
        }

        if (question.length > 5000) {
            return res.status(400).json({
                error: "Question is too long."
            });
        }

        // VALIDATE HISTORY
        const history = Array.isArray(req.body.history)
            ? req.body.history
                .filter(item =>
                    item &&
                    (item.role === "user" || item.role === "model") &&
                    Array.isArray(item.parts) &&
                    typeof item.parts[0]?.text === "string"
                )
                .slice(-10)
                .map(item => ({
                    role: item.role,
                    parts: [{
                        text: item.parts[0].text.slice(0, 5000)
                    }]
                }))
            : [];

        // GOOGLE SEARCH DETECTION
        const needsSearch =
            /\b(latest|today|current|recent|news|updates|price|2026|verify|fact check|source|reference)\b/i.test(question) ||
            /\b(aaj|atta|sadhya|navin|batmya)\b/i.test(question);

        // GEMINI API REQUEST
        const response = await ai.models.generateContent({

            model: "gemini-3.5-flash-lite",

            contents: [
                ...history,
                {
                    role: "user",
                    parts: [{
                        text: question.trim()
                    }]
                }
            ],

            config: {
                systemInstruction: accuracyInstructions,
                temperature: 0.2,

                ...(needsSearch ? {
                    tools: [
                        {
                            googleSearch: {}
                        }
                    ]
                } : {})
            }
        });

        // GET AI ANSWER
        const answer = response.text || "";

        if (!answer.trim()) {
            throw new Error("Empty AI response");
        }

        // SEARCH METADATA
        const metadata =
            response.candidates?.[0]?.groundingMetadata;

        // UNIQUE SOURCES
        const sources = [
            ...new Map(
                (metadata?.groundingChunks || [])
                    .filter(item => item.web?.uri)
                    .map(item => [
                        item.web.uri,
                        item.web
                    ])
            ).values()
        ];

        const searchQueries =
            metadata?.webSearchQueries || [];

        // FINAL ANSWER
        let finalAnswer = answer;

        if (sources.length > 0) {

            finalAnswer += "\n\n### Sources\n";

            sources.forEach((source, index) => {
                finalAnswer +=
                    `\n- [${source.title || `Source ${index + 1}`}](${source.uri})`;
            });
        }

        if (searchQueries.length > 0) {

            finalAnswer += "\n\n### Google Search suggestions\n";

            searchQueries.forEach((query, index) => {
                finalAnswer +=
                    `\n- [Search suggestion ${index + 1}](https://www.google.com/search?q=${encodeURIComponent(query)})`;
            });
        }

        // SEND SUCCESS RESPONSE
        return res.json({
            status: "success",
            answer: finalAnswer,
            grounded: sources.length > 0
        });

    } catch (error) {

        // BACKEND ERROR HANDLING
        console.error("RUJIQ AI ERROR:", error);

        return res.status(500).json({
            error: "Unable to get a reliable AI response. Please try again."
        });

    }

});
const path = require("path");

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/style.css", (req, res) => {
    res.sendFile(path.join(__dirname, "style.css"));
});

app.get("/script.js", (req, res) => {
    res.sendFile(path.join(__dirname, "script.js"));
});

const path = require("path");

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});
// START SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Rujiq AI running on port ${PORT}`);
});

